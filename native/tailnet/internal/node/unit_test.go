package node

import (
	"io/fs"
	"net"
	"net/http"
	"net/netip"
	"os"
	"path/filepath"
	"testing"
	"time"

	"tailscale.com/client/tailscale/apitype"
	"tailscale.com/ipn"
	"tailscale.com/ipn/ipnstate"
	"tailscale.com/tailcfg"
	"tailscale.com/types/key"
	"tailscale.com/types/views"
)

func peerStatus(id tailcfg.StableNodeID, host string, user tailcfg.UserID, tags ...string) *ipnstate.PeerStatus {
	p := &ipnstate.PeerStatus{ID: id, HostName: host, DNSName: host + ".tail.ts.net.", UserID: user, Online: true, OS: "linux"}
	if len(tags) > 0 {
		v := views.SliceOf(tags)
		p.Tags = &v
	}
	return p
}

func TestBuildStatusIdentity(t *testing.T) {
	expiry := time.Date(2027, 5, 1, 12, 0, 0, 0, time.UTC)
	st := &ipnstate.Status{
		BackendState:   "Running",
		AuthURL:        "https://login.example/a/1",
		TailscaleIPs:   []netip.Addr{netip.MustParseAddr("100.64.0.1")},
		Self:           peerStatus("nSelf", "me", 1),
		MagicDNSSuffix: "tail.ts.net",
		User: map[tailcfg.UserID]tailcfg.UserProfile{
			1: {ID: 1, LoginName: "me@example.com", DisplayName: "Me", ProfilePicURL: "https://pics.example/me.png"},
			2: {ID: 2, LoginName: "tagged-devices"},
			3: {ID: 3, LoginName: "other@example.com"},
		},
		Peer: map[key.NodePublic]*ipnstate.PeerStatus{
			key.NewNode().Public(): peerStatus("nB", "b", 1),
			key.NewNode().Public(): peerStatus("nT", "t", 2, "tag:server"),
			key.NewNode().Public(): peerStatus("nO", "o", 3),
		},
	}
	st.Self.KeyExpiry = &expiry
	out := buildStatus(st, Config{}, false, "")
	if out.State != StateRunning || out.AuthURL != nil {
		t.Fatalf("state %s, authUrl %v", out.State, out.AuthURL)
	}
	if *out.LoginServer != ipn.DefaultControlURL {
		t.Fatalf("loginServer = %s", *out.LoginServer)
	}
	if out.SelfUser == nil || *out.SelfUser != (User{LoginName: "me@example.com", DisplayName: "Me", ProfilePicURL: "https://pics.example/me.png"}) {
		t.Fatalf("selfUser = %+v", out.SelfUser)
	}
	if *out.NodeID != "nSelf" || *out.KeyExpiry != "2027-05-01T12:00:00Z" || *out.HostName != "me" {
		t.Fatalf("status = %s", out.JSON())
	}
	byHost := map[string]Peer{}
	for _, p := range out.Peers {
		byHost[p.HostName] = p
	}
	if p := byHost["b"]; p.ID != "nB" || p.UserLoginName == nil || *p.UserLoginName != "me@example.com" || len(p.Tags) != 0 {
		t.Fatalf("peer b = %+v", p)
	}
	if p := byHost["t"]; p.UserLoginName != nil || len(p.Tags) != 1 || p.Tags[0] != "tag:server" {
		t.Fatalf("tagged peer = %+v", p)
	}
	if p := byHost["o"]; *p.UserLoginName != "other@example.com" || *p.DNSName != "o.tail.ts.net" {
		t.Fatalf("peer o = %+v", p)
	}

	st.BackendState = "NeedsLogin"
	st.Self = nil
	out = buildStatus(st, Config{ControlURL: "https://hs.example", Hostname: "pc"}, false, "")
	if out.State != StateNeedsLogin || out.AuthURL == nil || *out.AuthURL != "https://login.example/a/1" {
		t.Fatalf("needs_login status = %s", out.JSON())
	}
	if out.SelfUser != nil || out.NodeID != nil || *out.LoginServer != "https://hs.example" {
		t.Fatalf("needs_login status = %s", out.JSON())
	}

	// A tagged self node has no user owner.
	st.BackendState = "Running"
	st.Self = peerStatus("nSelf", "me", 2, "tag:tesseract-desktop")
	if out = buildStatus(st, Config{}, false, ""); out.SelfUser != nil {
		t.Fatalf("tagged self user = %+v", out.SelfUser)
	}
}

func TestWhoIsResult(t *testing.T) {
	hi := (&tailcfg.Hostinfo{Hostname: "phone"}).View()
	res := whoIsResult(&apitype.WhoIsResponse{
		Node:        &tailcfg.Node{StableID: "n1", Name: "phone.tail.ts.net.", Hostinfo: hi},
		UserProfile: &tailcfg.UserProfile{LoginName: "me@example.com"},
	})
	if res.User == nil || res.User.LoginName != "me@example.com" || res.User.DisplayName != "me@example.com" {
		t.Fatalf("user = %+v", res.User)
	}
	if nd := res.Node; nd.ID != "n1" || nd.Name != "phone.tail.ts.net" || nd.HostName != "phone" || nd.Tags == nil || len(nd.Tags) != 0 {
		t.Fatalf("node = %+v", res.Node)
	}
	tagged := whoIsResult(&apitype.WhoIsResponse{
		Node:        &tailcfg.Node{StableID: "n2", Name: "srv.", ComputedName: "srv", Tags: []string{"tag:server"}},
		UserProfile: &tailcfg.UserProfile{LoginName: "tagged-devices"},
	})
	if tagged.User != nil || tagged.Node.HostName != "srv" || tagged.Node.Tags[0] != "tag:server" {
		t.Fatalf("tagged = %+v %+v", tagged.User, tagged.Node)
	}
}

type fakeConn struct {
	net.Conn
	local, remote net.Addr
}

func (c fakeConn) LocalAddr() net.Addr  { return c.local }
func (c fakeConn) RemoteAddr() net.Addr { return c.remote }

func TestPeerAddrTranslation(t *testing.T) {
	n := &Node{peerAddrs: map[string]string{}}
	in := fakeConn{remote: &net.TCPAddr{IP: net.ParseIP("100.64.0.7"), Port: 40000}}
	out := fakeConn{local: &net.TCPAddr{IP: net.ParseIP("127.0.0.1"), Port: 51234}}
	release := n.trackPeerAddr(in, out)
	for _, addr := range []string{"127.0.0.1:51234", "[::ffff:127.0.0.1]:51234"} {
		if got := n.PeerAddr(addr); got != "100.64.0.7:40000" {
			t.Fatalf("PeerAddr(%s) = %s", addr, got)
		}
	}
	if got := n.PeerAddr("100.64.0.9:1"); got != "100.64.0.9:1" {
		t.Fatalf("untracked addr = %s", got)
	}
	release()
	if got := n.PeerAddr("127.0.0.1:51234"); got != "127.0.0.1:51234" {
		t.Fatalf("after release = %s", got)
	}
}

func TestCreateUnique(t *testing.T) {
	dir := t.TempDir()
	for _, want := range []string{"a.tar.gz", "a.tar (1).gz", "a.tar (2).gz"} {
		path, f, err := createUnique(dir, "a.tar.gz")
		if err != nil {
			t.Fatal(err)
		}
		f.Close()
		if filepath.Base(path) != want {
			t.Fatalf("createUnique = %s, want %s", path, want)
		}
	}
	for _, bad := range []string{"", ".", "..", "../x", "a/b", `a\b`} {
		if validWaitingName(bad) == nil {
			t.Fatalf("validWaitingName(%q) accepted", bad)
		}
	}
	if err := validWaitingName("photo.jpg"); err != nil {
		t.Fatal(err)
	}
}

func TestServeLocalAPISocket(t *testing.T) {
	n := &Node{closed: true}
	// Short path: unix socket paths are limited to ~104 bytes.
	dir, err := os.MkdirTemp("", "tn")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(dir)
	path := filepath.Join(dir, "whois.sock")
	stale, err := net.Listen("unix", path)
	if err != nil {
		t.Fatal(err)
	}
	stale.(*net.UnixListener).SetUnlinkOnClose(false)
	stale.Close()

	closer, err := n.ServeLocalAPI(path)
	if err != nil {
		t.Fatalf("ServeLocalAPI over a stale socket: %v", err)
	}
	fi, err := os.Stat(path)
	if err != nil || fi.Mode().Type() != fs.ModeSocket || fi.Mode().Perm() != 0o600 {
		t.Fatalf("socket mode = %v, %v", fi, err)
	}
	c := &http.Client{Transport: &http.Transport{Dial: func(string, string) (net.Conn, error) { return net.Dial("unix", path) }}}
	for _, tc := range []struct {
		path string
		code int
	}{
		{"/localapi/v0/whois?addr=100.64.0.1:1", http.StatusServiceUnavailable},
		{"/localapi/v0/whois", http.StatusBadRequest},
		{"/localapi/v0/status", http.StatusServiceUnavailable},
		{"/localapi/v0/prefs", http.StatusNotFound},
	} {
		res, err := c.Get("http://local-tailscaled.sock" + tc.path)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != tc.code {
			t.Fatalf("GET %s = %d, want %d", tc.path, res.StatusCode, tc.code)
		}
	}
	if err := closer.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Fatalf("socket left after Close: %v", err)
	}

	file := filepath.Join(dir, "plain")
	os.WriteFile(file, nil, 0o600)
	if _, err := n.ServeLocalAPI(file); err == nil {
		t.Fatal("ServeLocalAPI replaced a regular file")
	}
}
