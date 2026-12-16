package node

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"net/http/httputil"
	"path"
	"strings"
	"sync"
	"time"

	"tailscale.com/types/logger"
)

// ClaimPath is the controller route that trades the caller's tailnet identity
// for a device token (POST /v1/auth/claim, restPaths.authClaim in
// packages/protocol). Forwards refuse it: their loopback port is open to every
// process on the device, and the controller would see this node as the caller.
// Claims go through Node.Claim instead, which dials over the tailnet directly.
const ClaimPath = "/v1/auth/claim"

const (
	forwardReadHeaderTimeout = time.Minute
	forwardIdleConnTimeout   = 90 * time.Second
	forwardMaxIdlePerHost    = 8
)

// forwardBlockedJSON is the body of the 403 a forward answers for ClaimPath.
const forwardBlockedJSON = `{"error":{"code":"claim_forbidden","message":"Claims cannot go through a local forward"}}`

// isClaimPath reports whether a decoded request path reaches ClaimPath (or a
// sub-path), after dot segments, duplicate slashes and case are normalized, so
// spellings like "/v1/auth/./CLAIM" or "//v1/auth/claim/" are refused too.
func isClaimPath(p string) bool {
	clean := path.Clean("/" + strings.ToLower(p))
	return clean == ClaimPath || strings.HasPrefix(clean, ClaimPath+"/")
}

// httpForward serves HTTP (and WebSocket upgrades) on a loopback listener and
// reverse-proxies each request to one tailnet host:port. Unlike a raw TCP pipe
// it sees every request on a kept-alive connection, so it can refuse ClaimPath.
type httpForward struct {
	ln        net.Listener
	srv       *http.Server
	transport *http.Transport
	cancel    context.CancelFunc

	mu     sync.Mutex
	closed bool
	conns  map[net.Conn]struct{}
}

// trackedConn removes itself from its forward when closed, including after
// ReverseProxy hijacked it for a WebSocket upgrade (http.Server no longer
// tracks those, so close() has to).
type trackedConn struct {
	net.Conn
	f    *httpForward
	once sync.Once
}

func (c *trackedConn) Close() error {
	c.once.Do(func() { c.f.untrack(c) })
	return c.Conn.Close()
}

type trackingListener struct {
	net.Listener
	f *httpForward
}

func (l trackingListener) Accept() (net.Conn, error) {
	for {
		c, err := l.Listener.Accept()
		if err != nil {
			return nil, err
		}
		tc := &trackedConn{Conn: c, f: l.f}
		if l.f.track(tc) {
			return tc, nil
		}
		c.Close()
	}
}

func newHTTPForward(parent context.Context, ln net.Listener, target string, dial func(context.Context, string, string) (net.Conn, error), logf logger.Logf) *httpForward {
	ctx, cancel := context.WithCancel(parent)
	f := &httpForward{ln: ln, cancel: cancel, conns: map[net.Conn]struct{}{}}
	f.transport = &http.Transport{
		DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			ctx, cancel := context.WithTimeout(ctx, dialTimeout)
			defer cancel()
			return dial(ctx, "tcp", target)
		},
		DisableCompression:  true,
		MaxIdleConnsPerHost: forwardMaxIdlePerHost,
		IdleConnTimeout:     forwardIdleConnTimeout,
	}
	rp := &httputil.ReverseProxy{
		Rewrite: func(pr *httputil.ProxyRequest) {
			pr.Out.URL.Scheme = "http"
			pr.Out.URL.Host = target
			pr.Out.Host = pr.In.Host
		},
		Transport:     f.transport,
		FlushInterval: -1,
		ErrorLog:      log.New(logWriter(logf), "", 0),
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) {
			if ctx.Err() == nil && !errors.Is(err, context.Canceled) {
				logf("tailnet: forward to %s: %v", target, err)
			}
			w.WriteHeader(http.StatusBadGateway)
		},
	}
	f.srv = &http.Server{
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if isClaimPath(r.URL.Path) {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusForbidden)
				w.Write([]byte(forwardBlockedJSON))
				return
			}
			rp.ServeHTTP(w, r)
		}),
		ReadHeaderTimeout: forwardReadHeaderTimeout,
		BaseContext:       func(net.Listener) context.Context { return ctx },
		ErrorLog:          log.New(logWriter(logf), "", 0),
	}
	go f.srv.Serve(trackingListener{Listener: ln, f: f})
	return f
}

func (f *httpForward) track(c net.Conn) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.closed {
		return false
	}
	f.conns[c] = struct{}{}
	return true
}

func (f *httpForward) untrack(c net.Conn) {
	f.mu.Lock()
	delete(f.conns, c)
	f.mu.Unlock()
}

func (f *httpForward) port() int {
	if a, ok := f.ln.Addr().(*net.TCPAddr); ok {
		return a.Port
	}
	return 0
}

// close stops listening and closes every connection, upgraded ones included.
func (f *httpForward) close() {
	f.mu.Lock()
	if f.closed {
		f.mu.Unlock()
		return
	}
	f.closed = true
	conns := f.conns
	f.conns = map[net.Conn]struct{}{}
	f.mu.Unlock()
	f.cancel()
	f.srv.Close()
	for c := range conns {
		c.Close()
	}
	f.transport.CloseIdleConnections()
}

// logWriter adapts a Logf to the io.Writer a log.Logger wants.
type logWriter logger.Logf

func (w logWriter) Write(p []byte) (int, error) {
	w("%s", strings.TrimRight(string(p), "\n"))
	return len(p), nil
}
