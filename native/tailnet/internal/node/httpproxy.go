package node

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/http/httputil"
	"strconv"
	"strings"

	"tailscale.com/types/logger"
)

// ProxySecretHeader carries the secret that lets a request through HTTPProxy
// reach ClaimPath. It is never forwarded.
const ProxySecretHeader = "X-Tesseract-Proxy-Secret"

type targetKey struct{}

// httpProxy is an HTTP forward proxy on loopback for the desktop app, which
// reaches many peers with one listener. It takes absolute-form requests and
// CONNECT (Chromium's WebSockets), only for targets allow accepts. CONNECT
// tunnels are parsed as HTTP too, so ClaimPath stays refused inside them:
// any local process can open the port (see Forward). Only an absolute-form
// request carrying the secret may claim.
type httpProxy struct {
	secret  string
	allow   func(host string) bool
	rp      *httputil.ReverseProxy
	srv     *http.Server
	tunnels *http.Server
	conns   *connListener
	cancel  context.CancelFunc
}

// tunnelConn is a hijacked CONNECT connection and the host:port it asked for.
type tunnelConn struct {
	net.Conn
	r      io.Reader
	target string
}

func (c *tunnelConn) Read(b []byte) (int, error) { return c.r.Read(b) }

// connListener feeds accepted CONNECT tunnels to an http.Server.
type connListener struct {
	addr net.Addr
	ch   chan net.Conn
	ctx  context.Context
}

func (l *connListener) Accept() (net.Conn, error) {
	select {
	case c := <-l.ch:
		return c, nil
	case <-l.ctx.Done():
		return nil, net.ErrClosed
	}
}

func (l *connListener) Close() error   { return nil }
func (l *connListener) Addr() net.Addr { return l.addr }

func newHTTPProxy(parent context.Context, ln net.Listener, secret string, allow func(string) bool, dial func(context.Context, string, string) (net.Conn, error), logf logger.Logf) *httpProxy {
	ctx, cancel := context.WithCancel(parent)
	errorLog := log.New(logWriter(logf), "", 0)
	p := &httpProxy{secret: secret, allow: allow, cancel: cancel}
	p.rp = &httputil.ReverseProxy{
		Rewrite: func(pr *httputil.ProxyRequest) {
			target := pr.In.Context().Value(targetKey{}).(string)
			pr.Out.URL.Scheme = "http"
			pr.Out.URL.Host = target
			pr.Out.Host = target
			pr.Out.Header.Del(ProxySecretHeader)
		},
		Transport: &http.Transport{
			DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
				ctx, cancel := context.WithTimeout(ctx, dialTimeout)
				defer cancel()
				return dial(ctx, network, addr)
			},
			DisableCompression:  true,
			MaxIdleConnsPerHost: forwardMaxIdlePerHost,
			IdleConnTimeout:     forwardIdleConnTimeout,
		},
		FlushInterval: -1,
		ErrorLog:      errorLog,
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) {
			if ctx.Err() == nil && !errors.Is(err, context.Canceled) {
				logf("tailnet: proxy to %v: %v", r.URL.Host, err)
			}
			w.WriteHeader(http.StatusBadGateway)
		},
	}
	p.conns = &connListener{addr: ln.Addr(), ch: make(chan net.Conn), ctx: ctx}
	p.srv = &http.Server{Handler: http.HandlerFunc(p.serve), ReadHeaderTimeout: forwardReadHeaderTimeout, ErrorLog: errorLog}
	p.tunnels = &http.Server{
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			p.forward(w, r, false)
		}),
		ReadHeaderTimeout: forwardReadHeaderTimeout,
		ErrorLog:          errorLog,
		ConnContext: func(ctx context.Context, c net.Conn) context.Context {
			return context.WithValue(ctx, targetKey{}, c.(*tunnelConn).target)
		},
	}
	go p.srv.Serve(ln)
	go p.tunnels.Serve(p.conns)
	return p
}

// target checks hostport against allow and adds the default HTTP port.
func (p *httpProxy) target(hostport string) (string, bool) {
	host, portStr, err := net.SplitHostPort(hostport)
	if err != nil {
		host, portStr = hostport, "80"
	}
	port, err := strconv.Atoi(portStr)
	if err != nil || !validPort(port) || !p.allow(host) {
		return "", false
	}
	return forwardKey(host, port), true
}

func (p *httpProxy) serve(w http.ResponseWriter, r *http.Request) {
	connect := r.Method == http.MethodConnect
	if !connect && r.URL.Scheme != "http" {
		http.Error(w, "want an absolute http URL", http.StatusBadRequest)
		return
	}
	// r.Host is the URL's authority here: net/http ignores the Host header
	// of absolute-form requests.
	target, ok := p.target(r.Host)
	if !ok {
		http.Error(w, "not a peer of this tailnet", http.StatusForbidden)
		return
	}
	if connect {
		p.tunnel(w, target)
		return
	}
	secret := r.Header.Get(ProxySecretHeader)
	trusted := p.secret != "" && subtle.ConstantTimeCompare([]byte(secret), []byte(p.secret)) == 1
	p.forward(w, r.WithContext(context.WithValue(r.Context(), targetKey{}, target)), trusted)
}

func (p *httpProxy) forward(w http.ResponseWriter, r *http.Request, trusted bool) {
	if !trusted && isClaimPath(r.URL.Path) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusForbidden)
		w.Write([]byte(forwardBlockedJSON))
		return
	}
	p.rp.ServeHTTP(w, r)
}

func (p *httpProxy) tunnel(w http.ResponseWriter, target string) {
	c, brw, err := http.NewResponseController(w).Hijack()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if _, err := io.WriteString(c, "HTTP/1.1 200 Connection Established\r\n\r\n"); err != nil {
		c.Close()
		return
	}
	select {
	case p.conns.ch <- &tunnelConn{Conn: c, r: brw.Reader, target: target}:
	case <-p.conns.ctx.Done():
		c.Close()
	}
}

func (p *httpProxy) Close() error {
	p.cancel()
	p.tunnels.Close()
	return p.srv.Close()
}

// ownsName reports whether host is a MagicDNS name of the node's tailnet.
func (n *Node) ownsName(host string) bool {
	st := n.Status()
	if st.State != StateRunning || st.MagicDNSSuffix == nil {
		return false
	}
	return strings.HasSuffix(strings.ToLower(trimDot(host)), "."+strings.ToLower(*st.MagicDNSSuffix))
}

// ServeHTTPProxy starts the desktop app's HTTP proxy to this tailnet's
// MagicDNS names on 127.0.0.1:<random> and returns its port. Claims need
// secret in ProxySecretHeader.
func (n *Node) ServeHTTPProxy(secret string) (int, io.Closer, error) {
	if n.isClosed() {
		return 0, nil, ErrNotStarted
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, nil, fmt.Errorf("tailnet: proxy listen: %w", err)
	}
	p := newHTTPProxy(n.ctx, ln, secret, n.ownsName, n.srv.Dial, n.userLogf())
	return ln.Addr().(*net.TCPAddr).Port, p, nil
}
