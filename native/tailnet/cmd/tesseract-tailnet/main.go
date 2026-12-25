// Command tesseract-tailnet runs an embedded tailnet node for desktop hosts.
// See docs/adr/0017-sign-in-with-tailscale.md and
// docs/adr/0014-embedded-tailnet-and-tesseract-accounts.md.
//
//	tesseract-tailnet up --state-dir D [--login-server URL] [--auth-key K] [--hostname H]
//	    [--serve 7701=127.0.0.1:7701 ...] [--whois-socket PATH] [--taildrop-dir DIR] [--proxy]
//	tesseract-tailnet version
//
// Without --login-server the node uses Tailscale's hosted control plane;
// without --auth-key (and no saved node) it logs in interactively and the
// status carries authUrl. `up` prints one TailnetStatus JSON object per line
// on stdout whenever the status changes. --proxy starts an HTTP proxy to the
// tailnet's MagicDNS names on loopback and prints "proxy: 127.0.0.1:PORT" on
// stdout; TESSERACT_TAILNET_PROXY_SECRET is the secret claims need. Logs go to stderr. Lines on stdin
// are commands: "login" restarts the interactive login, "logout" logs out,
// wipes the state and exits. SIGTERM or SIGINT stops the node.
package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"os"
	"os/signal"
	"runtime"
	"runtime/debug"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"tesseract/native/tailnet/internal/node"
)

// version is set at build time with -ldflags "-X main.version=...".
var version = "dev"

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}
	switch os.Args[1] {
	case "up":
		os.Exit(up(os.Args[2:]))
	case "version", "--version", "-v":
		fmt.Println(versionString())
	case "help", "--help", "-h":
		usage()
	default:
		fmt.Fprintf(os.Stderr, "tesseract-tailnet: unknown command %q\n", os.Args[1])
		usage()
		os.Exit(2)
	}
}

func usage() {
	fmt.Fprint(os.Stderr, `usage:
  tesseract-tailnet up --state-dir DIR [--login-server URL] [--auth-key KEY] [--hostname NAME]
      [--serve PORT=ADDR ...] [--whois-socket PATH] [--taildrop-dir DIR] [--proxy] [--verbose]
  tesseract-tailnet version

stdin commands for up: "login" (new login URL), "logout" (log out, wipe state, exit)
`)
}

func versionString() string {
	ts := "unknown"
	if bi, ok := debug.ReadBuildInfo(); ok {
		for _, d := range bi.Deps {
			if d.Path == "tailscale.com" {
				ts = d.Version
				if d.Replace != nil {
					ts = d.Replace.Version
				}
			}
		}
	}
	return fmt.Sprintf("tesseract-tailnet %s (tailscale.com %s, %s %s/%s)", version, ts, runtime.Version(), runtime.GOOS, runtime.GOARCH)
}

type serveSpec struct {
	port int
	addr string
}

type serveFlags []serveSpec

func (s *serveFlags) String() string {
	parts := make([]string, len(*s))
	for i, v := range *s {
		parts[i] = fmt.Sprintf("%d=%s", v.port, v.addr)
	}
	return strings.Join(parts, ",")
}

func (s *serveFlags) Set(v string) error {
	portStr, addr, ok := strings.Cut(v, "=")
	if !ok || addr == "" {
		return errors.New("want PORT=HOST:PORT")
	}
	port, err := strconv.Atoi(portStr)
	if err != nil || port <= 0 || port > 65535 {
		return fmt.Errorf("invalid port %q", portStr)
	}
	*s = append(*s, serveSpec{port: port, addr: addr})
	return nil
}

func up(args []string) int {
	fs := flag.NewFlagSet("up", flag.ContinueOnError)
	stateDir := fs.String("state-dir", "", "directory for the node state (required)")
	loginServer := fs.String("login-server", "", "control server URL (default: Tailscale)")
	authKey := fs.String("auth-key", "", "pre-auth key; omit to reuse the saved node or log in interactively")
	whoisSocket := fs.String("whois-socket", "", "serve LocalAPI status and whois on this unix socket (mode 0600)")
	taildropDir := fs.String("taildrop-dir", "", "move received Taildrop files into this directory")
	httpProxy := fs.Bool("proxy", false, "serve an HTTP proxy to the tailnet's names on a random loopback port")
	hostname := fs.String("hostname", "", "node hostname")
	verbose := fs.Bool("verbose", false, "print backend logs to stderr")
	var serves serveFlags
	fs.Var(&serves, "serve", "expose ADDR on the tailnet port PORT, as PORT=ADDR (repeatable)")
	if err := fs.Parse(args); err != nil {
		return 2
	}
	if fs.NArg() > 0 {
		fmt.Fprintf(os.Stderr, "tesseract-tailnet: unexpected arguments: %v\n", fs.Args())
		return 2
	}
	if *stateDir == "" {
		fmt.Fprintln(os.Stderr, "tesseract-tailnet: --state-dir is required")
		return 2
	}
	if *authKey == "" {
		*authKey = os.Getenv("TESSERACT_TAILNET_AUTH_KEY")
	}

	logger := log.New(os.Stderr, "tesseract-tailnet: ", log.LstdFlags)
	out := bufio.NewWriter(os.Stdout)
	var outMu sync.Mutex
	cfg := node.Config{
		StateDir:   *stateDir,
		ControlURL: *loginServer,
		AuthKey:    *authKey,
		Hostname:   *hostname,
		UserLogf:   logger.Printf,
		OnChange: func(js string) {
			outMu.Lock()
			defer outMu.Unlock()
			out.WriteString(js)
			out.WriteByte('\n')
			out.Flush()
		},
	}
	if *verbose {
		cfg.Logf = logger.Printf
	}

	sigs := make(chan os.Signal, 1)
	signal.Notify(sigs, syscall.SIGTERM, syscall.SIGINT)

	n, err := node.Start(cfg)
	if err != nil {
		logger.Print(err)
		return 1
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	code := 0
	for _, s := range serves {
		if err := n.Serve(s.port, s.addr); err != nil {
			logger.Printf("serve %d=%s: %v", s.port, s.addr, err)
			code = 1
		}
	}
	if code == 0 && *whoisSocket != "" {
		closer, err := n.ServeLocalAPI(*whoisSocket)
		if err != nil {
			logger.Print(err)
			code = 1
		} else {
			defer closer.Close()
		}
	}
	if code == 0 && *httpProxy {
		port, closer, err := n.ServeHTTPProxy(os.Getenv("TESSERACT_TAILNET_PROXY_SECRET"))
		if err != nil {
			logger.Print(err)
			code = 1
		} else {
			defer closer.Close()
			outMu.Lock()
			fmt.Fprintf(out, "proxy: 127.0.0.1:%d\n", port)
			out.Flush()
			outMu.Unlock()
		}
	}
	if code == 0 && *taildropDir != "" {
		go receiveFiles(ctx, n, *taildropDir, logger)
	}
	if code == 0 {
		logout := make(chan struct{})
		go readCommands(os.Stdin, n, logout, logger)
		select {
		case sig := <-sigs:
			logger.Printf("received %v, stopping", sig)
		case <-logout:
			cancel()
			if err := n.Logout(); err != nil {
				logger.Print(err)
				return 1
			}
			return 0
		}
	}
	cancel()
	if err := n.Stop(); err != nil {
		logger.Print(err)
	}
	return code
}

// readCommands handles stdin lines until EOF. "logout" closes logout.
func readCommands(r *os.File, n *node.Node, logout chan<- struct{}, logger *log.Logger) {
	sc := bufio.NewScanner(r)
	for sc.Scan() {
		switch cmd := strings.TrimSpace(sc.Text()); cmd {
		case "":
		case "login":
			if err := n.Login(); err != nil {
				logger.Print(err)
			}
		case "logout":
			close(logout)
			return
		default:
			logger.Printf("unknown command %q", cmd)
		}
	}
}

const (
	receiveWait  = time.Minute
	receiveRetry = 5 * time.Second
)

// receiveFiles moves each received Taildrop file into dir until ctx ends.
func receiveFiles(ctx context.Context, n *node.Node, dir string, logger *log.Logger) {
	lastErr := ""
	for ctx.Err() == nil {
		files, err := n.WaitingFiles(ctx, receiveWait)
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			if msg := err.Error(); msg != lastErr {
				lastErr = msg
				logger.Printf("taildrop: %v", err)
			}
			if !sleepCtx(ctx, receiveRetry) {
				return
			}
			continue
		}
		lastErr = ""
		failed := false
		for _, f := range files {
			path, err := n.ReceiveFile(ctx, f.Name, dir)
			if err != nil {
				logger.Printf("taildrop: receive %s: %v", f.Name, err)
				failed = true
				continue
			}
			logger.Printf("taildrop: received %s", path)
		}
		if failed && !sleepCtx(ctx, receiveRetry) {
			return
		}
	}
}

func sleepCtx(ctx context.Context, d time.Duration) bool {
	select {
	case <-ctx.Done():
		return false
	case <-time.After(d):
		return true
	}
}
