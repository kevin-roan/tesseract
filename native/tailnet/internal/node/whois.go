package node

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/netip"

	"tailscale.com/client/local"
	"tailscale.com/client/tailscale/apitype"
)

// ErrPeerNotFound is returned by WhoIs for an address no peer owns.
var ErrPeerNotFound = errors.New("tailnet: peer not found")

// WhoIsNode identifies the node behind a connection.
type WhoIsNode struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	HostName string   `json:"hostName"`
	Tags     []string `json:"tags"`
}

// WhoIsResult is the WhoIs answer of the gomobile API. User is null for
// tagged nodes, which have no user owner.
type WhoIsResult struct {
	User *User      `json:"user"`
	Node *WhoIsNode `json:"node"`
}

func canonicalAddr(addr string) string {
	if ap, err := netip.ParseAddrPort(addr); err == nil {
		return netip.AddrPortFrom(ap.Addr().Unmap(), ap.Port()).String()
	}
	return addr
}

// trackPeerAddr records which tailnet peer a Serve connection to the local
// daemon stands for: the daemon sees out's loopback address as its caller.
func (n *Node) trackPeerAddr(in, out net.Conn) func() {
	local := canonicalAddr(out.LocalAddr().String())
	remote := canonicalAddr(in.RemoteAddr().String())
	n.mu.Lock()
	n.peerAddrs[local] = remote
	n.mu.Unlock()
	return func() {
		n.mu.Lock()
		if n.peerAddrs[local] == remote {
			delete(n.peerAddrs, local)
		}
		n.mu.Unlock()
	}
}

// PeerAddr maps the loopback address a Serve connection arrived from to the
// tailnet ip:port of the peer behind it. Other addresses come back as given.
func (n *Node) PeerAddr(addr string) string {
	key := canonicalAddr(addr)
	n.mu.Lock()
	defer n.mu.Unlock()
	if remote, ok := n.peerAddrs[key]; ok {
		return remote
	}
	return addr
}

// WhoIsRaw is the LocalAPI whois answer for a tailnet ip:port, or for the
// loopback ip:port of a connection proxied by Serve.
func (n *Node) WhoIsRaw(ctx context.Context, proto, addr string) (*apitype.WhoIsResponse, error) {
	if n.isClosed() {
		return nil, ErrNotStarted
	}
	target := n.PeerAddr(addr)
	var (
		res *apitype.WhoIsResponse
		err error
	)
	if proto == "" {
		res, err = n.lc.WhoIs(ctx, target)
	} else {
		res, err = n.lc.WhoIsProto(ctx, proto, target)
	}
	if errors.Is(err, local.ErrPeerNotFound) {
		return nil, ErrPeerNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("tailnet: whois: %w", err)
	}
	return res, nil
}

// WhoIs identifies the user and node behind addr.
func (n *Node) WhoIs(ctx context.Context, addr string) (WhoIsResult, error) {
	res, err := n.WhoIsRaw(ctx, "", addr)
	if err != nil {
		return WhoIsResult{}, err
	}
	return whoIsResult(res), nil
}

func whoIsResult(res *apitype.WhoIsResponse) WhoIsResult {
	var out WhoIsResult
	tagged := false
	if res.Node != nil {
		tags := append([]string{}, res.Node.Tags...)
		tagged = len(tags) > 0
		out.Node = &WhoIsNode{
			ID:   string(res.Node.StableID),
			Name: trimDot(res.Node.Name),
			Tags: tags,
		}
		if res.Node.Hostinfo.Valid() {
			out.Node.HostName = res.Node.Hostinfo.Hostname()
		}
		if out.Node.HostName == "" {
			out.Node.HostName = res.Node.ComputedName
		}
	}
	if res.UserProfile != nil && res.UserProfile.LoginName != "" && !tagged {
		display := res.UserProfile.DisplayName
		if display == "" {
			display = res.UserProfile.LoginName
		}
		out.User = &User{LoginName: res.UserProfile.LoginName, DisplayName: display}
	}
	return out
}

func (n *Node) isClosed() bool {
	n.mu.Lock()
	defer n.mu.Unlock()
	return n.closed
}
