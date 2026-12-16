package node

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"tailscale.com/types/logger"
)

func TestIsClaimPath(t *testing.T) {
	for p, want := range map[string]bool{
		"/v1/auth/claim":       true,
		"/v1/auth/claim/":      true,
		"//v1/auth/claim":      true,
		"/v1/auth/./claim":     true,
		"/v1/auth/x/../claim":  true,
		"/V1/Auth/CLAIM":       true,
		"/v1/auth/claim/extra": true,
		"v1/auth/claim":        true,
		"/v1/auth/claims":      false,
		"/v1/health":           false,
		"/v1/auth":             false,
		"/":                    false,
	} {
		if got := isClaimPath(p); got != want {
			t.Errorf("isClaimPath(%q) = %v, want %v", p, got, want)
		}
	}
}

// startForward runs an httpForward whose "tailnet" dial reaches backend.
func startForward(t *testing.T, backend http.Handler) (*httpForward, string, *atomic.Int32) {
	t.Helper()
	hits := &atomic.Int32{}
	web := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		backend.ServeHTTP(w, r)
	}))
	t.Cleanup(web.Close)
	backendAddr := strings.TrimPrefix(web.URL, "http://")
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	dial := func(ctx context.Context, network, addr string) (net.Conn, error) {
		if addr != "peer.example:7700" {
			return nil, fmt.Errorf("dial %s, want the forward target", addr)
		}
		var d net.Dialer
		return d.DialContext(ctx, network, backendAddr)
	}
	f := newHTTPForward(context.Background(), ln, "peer.example:7700", dial, logger.Discard)
	t.Cleanup(f.close)
	return f, fmt.Sprintf("127.0.0.1:%d", f.port()), hits
}

func TestHTTPForwardProxiesAndRefusesClaims(t *testing.T) {
	_, addr, hits := startForward(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "%s %s host=%s xff=%q auth=%s", r.Method, r.URL.RequestURI(), r.Host, r.Header.Get("X-Forwarded-For"), r.Header.Get("Authorization"))
	}))

	req, _ := http.NewRequest("GET", "http://"+addr+"/v1/health?x=1", nil)
	req.Header.Set("Authorization", "Bearer t")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(res.Body)
	res.Body.Close()
	if want := fmt.Sprintf("GET /v1/health?x=1 host=%s xff=\"\" auth=Bearer t", addr); string(body) != want {
		t.Fatalf("proxied = %q, want %q", body, want)
	}

	for _, p := range []string{"/v1/auth/claim", "/v1/auth/cl%61im", "/v1/auth%2Fclaim", "//v1/auth/./claim/"} {
		res, err := http.Post("http://"+addr+p, "application/json", strings.NewReader(`{}`))
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(res.Body)
		res.Body.Close()
		if res.StatusCode != http.StatusForbidden || !strings.Contains(string(b), "claim_forbidden") {
			t.Fatalf("POST %s = %d %q, want 403 claim_forbidden", p, res.StatusCode, b)
		}
	}

	// A claim smuggled after an allowed request on one kept-alive connection.
	conn, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	fmt.Fprintf(conn, "GET /v1/health HTTP/1.1\r\nHost: x\r\n\r\nPOST /v1/auth/claim HTTP/1.1\r\nHost: x\r\nContent-Length: 0\r\n\r\n")
	br := bufio.NewReader(conn)
	first, err := http.ReadResponse(br, nil)
	if err != nil || first.StatusCode != 200 {
		t.Fatalf("first response = %v, %v", first, err)
	}
	io.Copy(io.Discard, first.Body)
	second, err := http.ReadResponse(br, nil)
	if err != nil || second.StatusCode != http.StatusForbidden {
		t.Fatalf("second response = %v, %v; want 403", second, err)
	}
	if got := hits.Load(); got != 2 {
		t.Fatalf("backend hits = %d, want 2 (claims never reach it)", got)
	}
}

func TestHTTPForwardUpgradesAndCloses(t *testing.T) {
	f, addr, _ := startForward(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Upgrade") != "echo" {
			http.Error(w, "no upgrade", 400)
			return
		}
		c, brw, err := http.NewResponseController(w).Hijack()
		if err != nil {
			return
		}
		defer c.Close()
		brw.WriteString("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: echo\r\n\r\n")
		brw.Flush()
		io.Copy(c, brw)
	}))
	conn, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	fmt.Fprintf(conn, "GET /v1/ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: echo\r\n\r\n")
	br := bufio.NewReader(conn)
	res, err := http.ReadResponse(br, nil)
	if err != nil || res.StatusCode != http.StatusSwitchingProtocols {
		t.Fatalf("upgrade = %v, %v", res, err)
	}
	fmt.Fprint(conn, "ping\n")
	line, err := br.ReadString('\n')
	if err != nil || line != "ping\n" {
		t.Fatalf("echo = %q, %v", line, err)
	}

	f.close()
	conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	if _, err := br.ReadByte(); err == nil {
		t.Fatal("upgraded connection survived close")
	}
	if c, err := net.DialTimeout("tcp", addr, time.Second); err == nil {
		c.Close()
		t.Fatal("closed forward still accepts")
	}
}
