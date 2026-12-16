package node

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"time"
)

const localAPITimeout = 5 * time.Second

// LocalAPIHandler serves the read-only subset of tailscaled's LocalAPI that
// the Tesseract controllers use, with the same JSON shapes:
//
//	GET /localapi/v0/status
//	GET /localapi/v0/whois?addr=IP:PORT[&proto=tcp]
//
// whois also resolves the loopback address of a connection proxied by Serve.
func (n *Node) LocalAPIHandler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /localapi/v0/status", func(w http.ResponseWriter, r *http.Request) {
		if n.isClosed() {
			http.Error(w, ErrNotStarted.Error(), http.StatusServiceUnavailable)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), localAPITimeout)
		defer cancel()
		st, err := n.lc.Status(ctx)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		writeJSON(w, st)
	})
	mux.HandleFunc("GET /localapi/v0/whois", func(w http.ResponseWriter, r *http.Request) {
		addr := r.URL.Query().Get("addr")
		if addr == "" {
			http.Error(w, "missing addr", http.StatusBadRequest)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), localAPITimeout)
		defer cancel()
		res, err := n.WhoIsRaw(ctx, r.URL.Query().Get("proto"), addr)
		switch {
		case errors.Is(err, ErrPeerNotFound):
			http.Error(w, "no match for IP:port", http.StatusNotFound)
		case errors.Is(err, ErrNotStarted):
			http.Error(w, err.Error(), http.StatusServiceUnavailable)
		case err != nil:
			http.Error(w, err.Error(), http.StatusInternalServerError)
		default:
			writeJSON(w, res)
		}
	})
	return mux
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(v); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
	}
}

// ServeLocalAPI serves LocalAPIHandler on a unix socket at path, mode 0600.
// A stale socket at path is replaced; any other file there is an error.
func (n *Node) ServeLocalAPI(path string) (io.Closer, error) {
	if fi, err := os.Lstat(path); err == nil {
		if fi.Mode().Type() != fs.ModeSocket {
			return nil, fmt.Errorf("tailnet: %s exists and is not a socket", path)
		}
		if err := os.Remove(path); err != nil {
			return nil, fmt.Errorf("tailnet: remove stale socket: %w", err)
		}
	}
	ln, err := net.Listen("unix", path)
	if err != nil {
		return nil, fmt.Errorf("tailnet: listen %s: %w", path, err)
	}
	if err := os.Chmod(path, 0o600); err != nil {
		ln.Close()
		return nil, fmt.Errorf("tailnet: chmod %s: %w", path, err)
	}
	srv := &http.Server{Handler: n.LocalAPIHandler(), ReadHeaderTimeout: localAPITimeout}
	go srv.Serve(ln)
	return closerFunc(func() error {
		err := srv.Close()
		os.Remove(path)
		return err
	}), nil
}

type closerFunc func() error

func (f closerFunc) Close() error { return f() }
