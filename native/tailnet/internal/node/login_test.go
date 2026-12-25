package node

import (
	"context"
	"testing"
	"time"

	"tesseract/native/tailnet/internal/nodetest"
)

// TestSlowInteractiveLoginIsSaved signs in after the automatic login retry
// has come due: the login must still be saved, so that Taildrop works and a
// restart does not ask to sign in again.
func TestSlowInteractiveLoginIsSaved(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	controlURL, control := nodetest.StartOpenControl(t)
	control.RequireAuth = true
	n, _ := startNode(t, controlURL, "node-slow", "")
	st, err := n.Wait(ctx, func(s Status) bool { return s.AuthURL != nil })
	if err != nil {
		t.Fatalf("no authUrl: %s", st.JSON())
	}
	n.mu.Lock()
	n.lastLogin = time.Now().Add(-2 * loginRetryWait)
	n.mu.Unlock()
	if !control.CompleteAuth(*st.AuthURL) {
		t.Fatalf("CompleteAuth(%s) failed", *st.AuthURL)
	}
	first := waitRunning(t, ctx, n)

	// Fails with "Taildrop disabled" while the login has no saved profile.
	for {
		if _, err = n.WaitingFiles(ctx, 0); err == nil {
			break
		}
		select {
		case <-ctx.Done():
			t.Fatalf("Taildrop never came up: %v", err)
		case <-time.After(100 * time.Millisecond):
		}
		if time.Since(n.loginFinishedAt()) > 10*time.Second {
			t.Fatalf("Taildrop is off after login: %v", err)
		}
	}

	cfg := n.cfg
	cfg.OnChange = nil
	if err := n.Stop(); err != nil {
		t.Fatal(err)
	}
	control.RequireAuth = false // testcontrol would ask a known node to log in again
	n2, err := Start(cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer n2.Stop()
	if second := waitRunning(t, ctx, n2); second.IPs[0] != first.IPs[0] {
		t.Fatalf("restart registered a new node: %v -> %v", first.IPs, second.IPs)
	}
}

func (n *Node) loginFinishedAt() time.Time {
	n.mu.Lock()
	defer n.mu.Unlock()
	return n.loginFinished
}

func TestShouldRelogin(t *testing.T) {
	t0 := time.Now()
	n := &Node{}
	if n.shouldReloginLocked(true, t0) {
		t.Fatal("relogin as soon as the URL is missing")
	}
	// Having a URL in between starts the wait over.
	n.shouldReloginLocked(false, t0.Add(loginSettleWait))
	t1 := t0.Add(loginSettleWait + time.Second)
	if n.shouldReloginLocked(true, t1) {
		t.Fatal("the wait did not start over")
	}
	n.loginFinished = t1.Add(time.Second)
	if n.shouldReloginLocked(true, t1.Add(loginSettleWait)) {
		t.Fatal("relogin while a finished login settles")
	}
	t2 := n.loginFinished.Add(loginSettleWait)
	if !n.shouldReloginLocked(true, t2) {
		t.Fatal("no relogin once the URL stays missing")
	}
	if n.shouldReloginLocked(true, t2.Add(time.Second)) {
		t.Fatal("relogin ignores loginRetryWait")
	}
}
