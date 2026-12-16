package node

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"tesseract/native/tailnet/internal/nodetest"
)

// TestSameUserWhoIsAndTaildrop runs two nodes of one user: the serving node
// identifies its caller through a Serve proxy, and files go both ways.
func TestSameUserWhoIsAndTaildrop(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 120*time.Second)
	defer cancel()
	controlURL, control := nodetest.StartControl(t)
	control.AllNodesSameUser = true

	a, _ := startNode(t, controlURL, "node-a", nodetest.AuthKey)
	b, _ := startNode(t, controlURL, "node-b", nodetest.AuthKey)
	stA := waitRunning(t, ctx, a)
	stB := waitRunning(t, ctx, b)

	stA, err := a.Wait(ctx, func(s Status) bool {
		return s.SelfUser != nil && s.NodeID != nil && len(s.Peers) == 1 && s.Peers[0].UserLoginName != nil
	})
	if err != nil {
		t.Fatalf("A never saw its user and peer: %s", stA.JSON())
	}
	stB, _ = b.Wait(ctx, func(s Status) bool { return s.NodeID != nil })
	peer := stA.Peers[0]
	if peer.ID != *stB.NodeID || *peer.UserLoginName != stA.SelfUser.LoginName || len(peer.Tags) != 0 {
		t.Fatalf("peer = %+v, want id %s owned by %s", peer, *stB.NodeID, stA.SelfUser.LoginName)
	}

	// B serves a daemon that asks B who is calling, by its loopback remote address.
	whoCh := make(chan WhoIsResult, 4)
	api := httptest.NewServer(b.LocalAPIHandler())
	defer api.Close()
	web := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		who, err := b.WhoIs(r.Context(), r.RemoteAddr)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		whoCh <- who
		res, err := http.Get(api.URL + "/localapi/v0/whois?proto=tcp&addr=" + url.QueryEscape(r.RemoteAddr))
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		defer res.Body.Close()
		w.WriteHeader(res.StatusCode)
		var raw map[string]any
		json.NewDecoder(res.Body).Decode(&raw)
		json.NewEncoder(w).Encode(raw)
	}))
	defer web.Close()
	if err := b.Serve(8080, strings.TrimPrefix(web.URL, "http://")); err != nil {
		t.Fatal(err)
	}
	port, err := a.Forward(stB.IPs[0], 8080)
	if err != nil {
		t.Fatal(err)
	}
	body := get(t, ctx, fmt.Sprintf("http://127.0.0.1:%d/", port))
	who := <-whoCh
	if who.User == nil || who.User.LoginName != stA.SelfUser.LoginName {
		t.Fatalf("whois user = %+v, want %s", who.User, stA.SelfUser.LoginName)
	}
	if who.Node == nil || who.Node.ID != *stA.NodeID || who.Node.HostName != "node-a" {
		t.Fatalf("whois node = %+v, want %s (node-a)", who.Node, *stA.NodeID)
	}
	var raw struct {
		Node        struct{ StableID string }
		UserProfile struct{ LoginName string }
	}
	if err := json.Unmarshal([]byte(body), &raw); err != nil {
		t.Fatalf("LocalAPI whois body %q: %v", body, err)
	}
	if raw.Node.StableID != *stA.NodeID || raw.UserProfile.LoginName != stA.SelfUser.LoginName {
		t.Fatalf("LocalAPI whois = %s", body)
	}
	if _, err := b.WhoIs(ctx, "127.0.0.1:1"); err != ErrPeerNotFound {
		t.Fatalf("WhoIs(unknown loopback) err = %v", err)
	}
	res, err := http.Get(api.URL + "/localapi/v0/status")
	if err != nil || res.StatusCode != 200 {
		t.Fatalf("LocalAPI status: %v %v", res, err)
	}
	var st struct{ BackendState string }
	json.NewDecoder(res.Body).Decode(&st)
	res.Body.Close()
	if st.BackendState != "Running" {
		t.Fatalf("LocalAPI status BackendState = %q", st.BackendState)
	}

	// Taildrop from A to B.
	var targets []FileTarget
	for ctx.Err() == nil {
		if targets, err = a.FileTargets(ctx); err == nil && len(targets) > 0 {
			break
		}
		time.Sleep(200 * time.Millisecond)
	}
	if len(targets) != 1 || targets[0].ID != *stB.NodeID || targets[0].HostName != "node-b" {
		t.Fatalf("file targets = %+v, %v", targets, err)
	}
	src := filepath.Join(t.TempDir(), "local-name.txt")
	if err := os.WriteFile(src, []byte("hello taildrop"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := a.SendFile(ctx, targets[0].ID, "hello.txt", src); err != nil {
		t.Fatalf("SendFile: %v", err)
	}
	if err := a.SendFile(ctx, targets[0].ID, "", src); err != nil {
		t.Fatalf("SendFile (default name): %v", err)
	}
	waitFiles := func(n int) []WaitingFile {
		for ctx.Err() == nil {
			files, err := b.WaitingFiles(ctx, time.Second)
			if err == nil && len(files) >= n {
				return files
			}
		}
		t.Fatalf("B never had %d waiting files", n)
		return nil
	}
	files := waitFiles(2)
	names := map[string]int64{}
	for _, f := range files {
		names[f.Name] = f.Size
	}
	if names["hello.txt"] != 14 || names["local-name.txt"] != 14 {
		t.Fatalf("waiting files = %+v", files)
	}

	dest := t.TempDir()
	if err := os.WriteFile(filepath.Join(dest, "hello.txt"), []byte("existing"), 0o600); err != nil {
		t.Fatal(err)
	}
	path, err := b.ReceiveFile(ctx, "hello.txt", dest)
	if err != nil {
		t.Fatalf("ReceiveFile: %v", err)
	}
	if path != filepath.Join(dest, "hello (1).txt") {
		t.Fatalf("received path = %s", path)
	}
	if got, _ := os.ReadFile(path); string(got) != "hello taildrop" {
		t.Fatalf("received content = %q", got)
	}
	if err := b.DeleteWaitingFile(ctx, "local-name.txt"); err != nil {
		t.Fatalf("DeleteWaitingFile: %v", err)
	}
	if files, err := b.WaitingFiles(ctx, 0); err != nil || len(files) != 0 {
		t.Fatalf("waiting files after receive and delete = %+v, %v", files, err)
	}
	if _, err := b.ReceiveFile(ctx, "../evil", dest); err == nil {
		t.Fatal("ReceiveFile accepted a path")
	}
}
