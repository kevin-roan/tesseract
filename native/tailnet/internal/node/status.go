package node

import (
	"encoding/json"
	"sort"
	"strings"
	"time"

	"tailscale.com/ipn"
	"tailscale.com/ipn/ipnstate"
)

// State values, matching TAILNET_STATES in @tesseract/protocol.
const (
	StateStopped    = "stopped"
	StateStarting   = "starting"
	StateNeedsLogin = "needs_login"
	StateRunning    = "running"
	StateError      = "error"
)

// Status mirrors TailnetStatusSchema in packages/protocol/src/schemas/account.ts.
// Nullable fields are pointers so they encode as null, never omitted.
type Status struct {
	State          string   `json:"state"`
	HostName       *string  `json:"hostName"`
	DNSName        *string  `json:"dnsName"`
	IPs            []string `json:"ips"`
	MagicDNSSuffix *string  `json:"magicDnsSuffix"`
	LoginServer    *string  `json:"loginServer"`
	Error          *string  `json:"error"`
	// AuthURL is the control server's interactive login URL, set only in needs_login.
	AuthURL *string `json:"authUrl"`
	// NodeID is this node's stable node id once registered.
	NodeID *string `json:"nodeId"`
	// SelfUser owns this node; null before login and for tagged nodes.
	SelfUser *User `json:"selfUser"`
	// KeyExpiry is when the node key expires (RFC 3339), null when it never does.
	KeyExpiry *string `json:"keyExpiry"`
	Peers     []Peer  `json:"peers"`
}

// User mirrors TailnetUserSchema.
type User struct {
	LoginName   string `json:"loginName"`
	DisplayName string `json:"displayName"`
	// ProfilePicURL is the login provider's photo, omitted when it has none.
	ProfilePicURL string `json:"profilePicUrl,omitempty"`
}

// Peer mirrors TailnetPeerSchema.
type Peer struct {
	ID       string   `json:"id"`
	HostName string   `json:"hostName"`
	DNSName  *string  `json:"dnsName"`
	IPs      []string `json:"ips"`
	OS       *string  `json:"os"`
	Online   bool     `json:"online"`
	// UserLoginName owns the peer; null for tagged peers.
	UserLoginName *string  `json:"userLoginName"`
	Tags          []string `json:"tags"`
}

const fallbackStatusJSON = `{"state":"error","hostName":null,"dnsName":null,"ips":[],"magicDnsSuffix":null,"loginServer":null,"error":"status encoding failed","authUrl":null,"nodeId":null,"selfUser":null,"keyExpiry":null,"peers":[]}`

// JSON encodes the status. It never fails for this type.
func (s Status) JSON() string {
	if s.IPs == nil {
		s.IPs = []string{}
	}
	if s.Peers == nil {
		s.Peers = []Peer{}
	}
	peers := make([]Peer, len(s.Peers))
	for i, p := range s.Peers {
		if p.IPs == nil {
			p.IPs = []string{}
		}
		if p.Tags == nil {
			p.Tags = []string{}
		}
		peers[i] = p
	}
	s.Peers = peers
	b, err := json.Marshal(s)
	if err != nil {
		// Unreachable: all fields are plain strings, bools and slices.
		return fallbackStatusJSON
	}
	return string(b)
}

// StoppedStatus is the status of a process with no node.
func StoppedStatus() Status {
	return Status{State: StateStopped, IPs: []string{}, Peers: []Peer{}}
}

func strOrNil(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func trimDot(s string) string { return strings.TrimSuffix(s, ".") }

// controlURLOrDefault is the control server a node with this ControlURL
// uses: empty means Tailscale's hosted control plane.
func controlURLOrDefault(controlURL string) string {
	if controlURL == "" {
		return ipn.DefaultControlURL
	}
	return controlURL
}

// mapBackendState converts an ipn.State name into a TailnetState.
// usingAuthKey hides the NeedsLogin state tailscaled briefly reports
// before it registers with an auth key.
func mapBackendState(backend string, usingAuthKey bool) string {
	switch backend {
	case "Running":
		return StateRunning
	case "Stopped":
		return StateStopped
	case "NeedsLogin":
		if usingAuthKey {
			return StateStarting
		}
		return StateNeedsLogin
	case "NeedsMachineAuth":
		return StateNeedsLogin
	default: // NoState, Starting
		return StateStarting
	}
}

func tagList(p *ipnstate.PeerStatus) []string {
	if p.Tags == nil || p.Tags.Len() == 0 {
		return []string{}
	}
	return p.Tags.AsSlice()
}

// ownerLogin is the user owning p; false for tagged peers and unknown users.
func ownerLogin(st *ipnstate.Status, p *ipnstate.PeerStatus) (User, bool) {
	if p.Tags != nil && p.Tags.Len() > 0 {
		return User{}, false
	}
	up, ok := st.User[p.UserID]
	if !ok || up.LoginName == "" {
		return User{}, false
	}
	display := up.DisplayName
	if display == "" {
		display = up.LoginName
	}
	return User{LoginName: up.LoginName, DisplayName: display, ProfilePicURL: up.ProfilePicURL}, true
}

// buildStatus converts an ipnstate.Status into a protocol Status.
func buildStatus(st *ipnstate.Status, cfg Config, usingAuthKey bool, errMsg string) Status {
	out := Status{
		State:       mapBackendState(st.BackendState, usingAuthKey),
		HostName:    strOrNil(cfg.Hostname),
		IPs:         []string{},
		LoginServer: strOrNil(controlURLOrDefault(cfg.ControlURL)),
		Peers:       []Peer{},
	}
	if out.State != StateRunning && errMsg != "" {
		out.State = StateError
		out.Error = strOrNil(errMsg)
	}
	if out.State == StateNeedsLogin {
		out.AuthURL = strOrNil(st.AuthURL)
	}
	if st.Self != nil {
		// Before registration Self.HostName is the OS hostname; prefer ours.
		if cfg.Hostname == "" && st.Self.HostName != "" {
			out.HostName = strOrNil(st.Self.HostName)
		}
		out.DNSName = strOrNil(trimDot(st.Self.DNSName))
		out.NodeID = strOrNil(string(st.Self.ID))
		if u, ok := ownerLogin(st, st.Self); ok {
			out.SelfUser = &u
		}
		if st.Self.KeyExpiry != nil && !st.Self.KeyExpiry.IsZero() {
			out.KeyExpiry = strOrNil(st.Self.KeyExpiry.UTC().Format(time.RFC3339))
		}
	}
	for _, ip := range st.TailscaleIPs {
		out.IPs = append(out.IPs, ip.String())
	}
	suffix := st.MagicDNSSuffix
	if st.CurrentTailnet != nil && st.CurrentTailnet.MagicDNSSuffix != "" {
		suffix = st.CurrentTailnet.MagicDNSSuffix
	}
	out.MagicDNSSuffix = strOrNil(trimDot(suffix))
	for _, p := range st.Peer {
		if p == nil {
			continue
		}
		peer := Peer{
			ID:       string(p.ID),
			HostName: p.HostName,
			DNSName:  strOrNil(trimDot(p.DNSName)),
			IPs:      []string{},
			OS:       strOrNil(p.OS),
			Online:   p.Online,
			Tags:     tagList(p),
		}
		if u, ok := ownerLogin(st, p); ok {
			peer.UserLoginName = strOrNil(u.LoginName)
		}
		for _, ip := range p.TailscaleIPs {
			peer.IPs = append(peer.IPs, ip.String())
		}
		out.Peers = append(out.Peers, peer)
	}
	sort.Slice(out.Peers, func(i, j int) bool {
		a, b := out.Peers[i], out.Peers[j]
		if a.HostName != b.HostName {
			return a.HostName < b.HostName
		}
		return strings.Join(a.IPs, ",") < strings.Join(b.IPs, ",")
	})
	return out
}
