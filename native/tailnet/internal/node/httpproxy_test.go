package node

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"tailscale.com/types/logger"
)

func startHTTPProxy(t *testing.T) string {
	t.Helper()
	web := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Upgrade") == "echo" {
			c, brw, err := http.NewResponseController(w).Hijack()
			if err != nil {
				return
			}
			defer c.Close()
			brw.WriteString("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: echo\r\n\r\n")
			brw.Flush()
			io.Copy(c, brw)
			return
		}
		fmt.Fprintf(w, "%s %s host=%s secret=%q", r.Method, r.URL.RequestURI(), r.Host, r.Header.Get(ProxySecretHeader))
	}))
	t.Cleanup(web.Close)
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	dial := func(ctx context.Context, network, addr string) (net.Conn, error) {
		if addr != "peer.example:7702" {
			return nil, fmt.Errorf("unexpected dial %s", addr)
		}
		var d net.Dialer
		return d.DialContext(ctx, network, strings.TrimPrefix(web.URL, "http://"))
	}
	allow := func(host string) bool { return strings.HasSuffix(host, ".example") }
	p := newHTTPProxy(context.Background(), ln, "s3cret", allow, dial, logger.Discard)
	t.Cleanup(func() { p.Close() })
	return ln.Addr().String()
}

func proxyRequest(t *testing.T, addr, method, target, secret string) (int, string) {
	t.Helper()
	client := &http.Client{Transport: &http.Transport{Proxy: http.ProxyURL(&url.URL{Scheme: "http", Host: addr}), DisableKeepAlives: true}}
	req, _ := http.NewRequest(method, target, nil)
	if secret != "" {
		req.Header.Set(ProxySecretHeader, secret)
	}
	res, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	return res.StatusCode, string(body)
}

func TestHTTPProxyRequests(t *testing.T) {
	addr := startHTTPProxy(t)
	const base = "http://peer.example:7702"
	if code, body := proxyRequest(t, addr, "GET", base+"/v1/health?x=1", ""); code != 200 || body != `GET /v1/health?x=1 host=peer.example:7702 secret=""` {
		t.Fatalf("health = %d %q", code, body)
	}
	for secret, want := range map[string]int{"": 403, "wrong": 403, "s3cret": 200} {
		code, body := proxyRequest(t, addr, "POST", base+"/v1/auth/claim", secret)
		if code != want || strings.Contains(body, "s3cret") {
			t.Fatalf("claim with %q = %d %q, want %d", secret, code, body, want)
		}
	}
	if code, _ := proxyRequest(t, addr, "GET", "http://127.0.0.1:22/", ""); code != 403 {
		t.Fatalf("non-tailnet target = %d, want 403", code)
	}
	res, err := http.Get("http://" + addr + "/v1/health")
	if err != nil || res.StatusCode != 400 {
		t.Fatalf("origin-form request = %v, %v; want 400", res, err)
	}
	res.Body.Close()
}

func connectTunnel(t *testing.T, addr, target string) (net.Conn, *bufio.Reader, int) {
	t.Helper()
	conn, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	fmt.Fprintf(conn, "CONNECT %s HTTP/1.1\r\nHost: %s\r\n\r\n", target, target)
	br := bufio.NewReader(conn)
	res, err := http.ReadResponse(br, &http.Request{Method: "CONNECT"})
	if err != nil {
		t.Fatal(err)
	}
	return conn, br, res.StatusCode
}

func TestHTTPProxyTunnels(t *testing.T) {
	addr := startHTTPProxy(t)
	if _, _, code := connectTunnel(t, addr, "127.0.0.1:22"); code != 403 {
		t.Fatalf("CONNECT to a non-tailnet target = %d, want 403", code)
	}
	conn, br, code := connectTunnel(t, addr, "peer.example:7702")
	if code != 200 {
		t.Fatalf("CONNECT = %d", code)
	}
	fmt.Fprintf(conn, "POST /v1/auth/claim HTTP/1.1\r\nHost: x\r\n%s: s3cret\r\nContent-Length: 0\r\n\r\n", ProxySecretHeader)
	res, err := http.ReadResponse(br, nil)
	if err != nil || res.StatusCode != 403 {
		t.Fatalf("claim in a tunnel = %v, %v; want 403", res, err)
	}
	io.Copy(io.Discard, res.Body)
	fmt.Fprint(conn, "GET /v1/ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: echo\r\n\r\n")
	res, err = http.ReadResponse(br, nil)
	if err != nil || res.StatusCode != http.StatusSwitchingProtocols {
		t.Fatalf("upgrade = %v, %v", res, err)
	}
	fmt.Fprint(conn, "ping\n")
	if line, err := br.ReadString('\n'); err != nil || line != "ping\n" {
		t.Fatalf("echo = %q, %v", line, err)
	}
}
