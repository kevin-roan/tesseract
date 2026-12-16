package node

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
)

// claimBody asks the controller to identify the caller by its tailnet
// identity (ADR 0017) instead of an account assertion.
const claimBody = `{"mode":"tailnet"}`

// maxClaimResponse bounds the claim response read into memory.
const maxClaimResponse = 64 << 10

// ClaimResult is the controller's answer to a tailnet claim: its HTTP status
// and raw body (a ClaimResponse on 2xx, an error envelope otherwise).
type ClaimResult struct {
	Status int    `json:"status"`
	Body   string `json:"body"`
}

// Claim posts a tailnet claim to the controller at host:port over the
// tailnet, from this node itself: no loopback socket is involved, so no other
// process on the device can ride on this node's identity (forwards refuse
// ClaimPath for that reason).
func (n *Node) Claim(ctx context.Context, host string, port int) (ClaimResult, error) {
	if host == "" || !validPort(port) {
		return ClaimResult{}, fmt.Errorf("tailnet: invalid claim target %q:%d", host, port)
	}
	if n.isClosed() {
		return ClaimResult{}, ErrNotStarted
	}
	url := "http://" + forwardKey(host, port) + ClaimPath
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, strings.NewReader(claimBody))
	if err != nil {
		return ClaimResult{}, fmt.Errorf("tailnet: claim request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	client := &http.Client{Transport: &http.Transport{DialContext: n.srv.Dial, DisableKeepAlives: true}}
	res, err := client.Do(req)
	if err != nil {
		return ClaimResult{}, fmt.Errorf("tailnet: claim: %w", err)
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, maxClaimResponse))
	if err != nil {
		return ClaimResult{}, fmt.Errorf("tailnet: claim response: %w", err)
	}
	return ClaimResult{Status: res.StatusCode, Body: string(body)}, nil
}
