// Package tailnet embeds one Tesseract Network (tsnet) node in the process.
//
// The API is gomobile-compatible: only package-level functions with string,
// int and error types; structured results are JSON strings. See
// docs/adr/0017-sign-in-with-tailscale.md and
// docs/adr/0014-embedded-tailnet-and-tesseract-accounts.md.
package tailnet

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"sync"
	"time"

	"tesseract/native/tailnet/internal/node"
)

// callTimeout bounds the short LocalAPI calls (whois, file lists).
const callTimeout = 10 * time.Second

var (
	mu           sync.Mutex
	current      *node.Node
	lastStateDir string
	stderrLog    = log.New(os.Stderr, "tailnet: ", log.LstdFlags)
)

func userLogf(format string, args ...any) { stderrLog.Printf(format, args...) }

func verboseLogf() func(string, ...any) {
	if os.Getenv("TESSERACT_TAILNET_VERBOSE") != "" {
		return userLogf
	}
	return nil
}

// Start starts the node, or returns nil when a node with the same stateDir,
// controlURL and hostname is already starting, running or waiting for a
// login. controlURL "" means Tailscale's hosted control plane. authKey ""
// reuses the node in stateDir, or else logs in interactively: the status
// turns needs_login with authUrl set, the URL to open in a browser. Start
// returns once the node is started; poll StatusJSON for progress.
func Start(stateDir, controlURL, authKey, hostname string) error {
	mu.Lock()
	defer mu.Unlock()
	if current != nil {
		cfg := current.Config()
		st := current.Status().State
		same := cfg.StateDir == stateDir && cfg.ControlURL == controlURL && cfg.Hostname == hostname
		if same && (st == node.StateRunning || st == node.StateStarting || st == node.StateNeedsLogin) {
			return nil
		}
		if err := current.Stop(); err != nil {
			userLogf("stop previous node: %v", err)
		}
		current = nil
	}
	n, err := node.Start(node.Config{
		StateDir:   stateDir,
		ControlURL: controlURL,
		AuthKey:    authKey,
		Hostname:   hostname,
		Logf:       verboseLogf(),
		UserLogf:   userLogf,
	})
	if err != nil {
		return err
	}
	current = n
	lastStateDir = stateDir
	return nil
}

// Stop stops the node, closing all forwarders and served ports. It is a
// no-op when no node is running.
func Stop() error {
	mu.Lock()
	defer mu.Unlock()
	if current == nil {
		return nil
	}
	err := current.Stop()
	current = nil
	return err
}

// Logout logs the node out of the control server and wipes its state
// directory. Without a running node it wipes the last used state directory.
func Logout() error {
	mu.Lock()
	defer mu.Unlock()
	if current == nil {
		if lastStateDir == "" {
			return nil
		}
		if err := os.RemoveAll(lastStateDir); err != nil {
			return fmt.Errorf("tailnet: remove state: %w", err)
		}
		return nil
	}
	err := current.Logout()
	current = nil
	return err
}

// StatusJSON returns the node status as a TailnetStatus JSON object
// (packages/protocol/src/schemas/account.ts).
func StatusJSON() string {
	mu.Lock()
	n := current
	mu.Unlock()
	if n == nil {
		return node.StoppedStatus().JSON()
	}
	return n.StatusJSON()
}

// Forward listens on 127.0.0.1 and proxies to host:port over the tailnet.
// host is a MagicDNS name or a tailnet IP. It returns the local port, the
// same one for repeated calls with the same host and port.
func Forward(host string, port int) (int, error) {
	mu.Lock()
	n := current
	mu.Unlock()
	if n == nil {
		return 0, node.ErrNotStarted
	}
	return n.Forward(host, port)
}

// CloseForward stops the forwarder for host:port, if any.
func CloseForward(host string, port int) {
	mu.Lock()
	n := current
	mu.Unlock()
	if n != nil {
		n.CloseForward(host, port)
	}
}

// Serve exposes localAddr (host:port) on the node's tailnet port.
func Serve(tailnetPort int, localAddr string) error {
	mu.Lock()
	n := current
	mu.Unlock()
	if n == nil {
		return node.ErrNotStarted
	}
	return n.Serve(tailnetPort, localAddr)
}

func running() (*node.Node, error) {
	mu.Lock()
	defer mu.Unlock()
	if current == nil {
		return nil, node.ErrNotStarted
	}
	return current, nil
}

func toJSON(v any) (string, error) {
	b, err := json.Marshal(v)
	if err != nil {
		return "", fmt.Errorf("tailnet: encode: %w", err)
	}
	return string(b), nil
}

// Login starts (or restarts) an interactive login, for a node that needs one
// or whose login URL went stale. StatusJSON's authUrl carries the new URL.
// It is a no-op while running.
func Login() error {
	n, err := running()
	if err != nil {
		return err
	}
	return n.Login()
}

// WhoIs identifies the caller behind a tailnet ip:port (or the loopback
// ip:port of a connection proxied by Serve) as JSON
// {"user":{"loginName","displayName"}|null,"node":{"id","name","hostName","tags"}|null}.
// user is null for tagged nodes; both are null when the address is unknown.
func WhoIs(remoteAddr string) string {
	empty := `{"user":null,"node":null}`
	n, err := running()
	if err != nil {
		return empty
	}
	ctx, cancel := context.WithTimeout(context.Background(), callTimeout)
	defer cancel()
	res, err := n.WhoIs(ctx, remoteAddr)
	if err != nil {
		return empty
	}
	js, err := toJSON(res)
	if err != nil {
		return empty
	}
	return js
}

// FileTargets returns the peers that accept Taildrop files as a JSON array of
// {"id","hostName","dnsName","os","online"}.
func FileTargets() (string, error) {
	n, err := running()
	if err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(context.Background(), callTimeout)
	defer cancel()
	fts, err := n.FileTargets(ctx)
	if err != nil {
		return "", err
	}
	return toJSON(fts)
}

// SendFile sends the file at path to the peer with stable node id peerID
// (TailnetPeer.id). name is the file name the peer sees ("" = base of path).
// It blocks until the transfer ends.
func SendFile(peerID, name, path string) error {
	n, err := running()
	if err != nil {
		return err
	}
	return n.SendFile(context.Background(), peerID, name, path)
}

// WaitingFiles returns received files not yet picked up as a JSON array of
// {"name","size"}.
func WaitingFiles() (string, error) {
	n, err := running()
	if err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(context.Background(), callTimeout)
	defer cancel()
	wfs, err := n.WaitingFiles(ctx, 0)
	if err != nil {
		return "", err
	}
	return toJSON(wfs)
}

// ReceiveFile moves the waiting file name into destDir and returns its new
// path. Existing files are never overwritten ("a.txt" -> "a (1).txt").
func ReceiveFile(name, destDir string) (string, error) {
	n, err := running()
	if err != nil {
		return "", err
	}
	return n.ReceiveFile(context.Background(), name, destDir)
}

// DeleteWaitingFile discards a waiting file.
func DeleteWaitingFile(name string) error {
	n, err := running()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), callTimeout)
	defer cancel()
	return n.DeleteWaitingFile(ctx, name)
}

// claimTimeout bounds Claim: a dial over the tailnet plus the controller's
// whois lookup.
const claimTimeout = 30 * time.Second

// Claim asks the Tesseract controller at host:port (a tailnet name or IP) for
// a device token by this node's tailnet identity, dialing over the tailnet
// from the node itself. It returns {"status":<http status>,"body":"<raw body>"}.
// Local forwards refuse the claim route, since any app on the device can
// reach their loopback port.
func Claim(host string, port int) (string, error) {
	n, err := running()
	if err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(context.Background(), claimTimeout)
	defer cancel()
	res, err := n.Claim(ctx, host, port)
	if err != nil {
		return "", err
	}
	return toJSON(res)
}
