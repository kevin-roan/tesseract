package node

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"tailscale.com/tailcfg"
)

// maxNameAttempts bounds the "name (n).ext" suffixes ReceiveFile tries.
const maxNameAttempts = 1000

// FileTarget is a peer that accepts Taildrop files.
type FileTarget struct {
	ID       string  `json:"id"`
	HostName string  `json:"hostName"`
	DNSName  *string `json:"dnsName"`
	OS       *string `json:"os"`
	Online   bool    `json:"online"`
}

// WaitingFile is a received file waiting to be picked up.
type WaitingFile struct {
	Name string `json:"name"`
	Size int64  `json:"size"`
}

// FileTargets lists the peers this node can send files to (same owner,
// online, file sharing allowed).
func (n *Node) FileTargets(ctx context.Context) ([]FileTarget, error) {
	if n.isClosed() {
		return nil, ErrNotStarted
	}
	fts, err := n.lc.FileTargets(ctx)
	if err != nil {
		return nil, fmt.Errorf("tailnet: file targets: %w", err)
	}
	out := make([]FileTarget, 0, len(fts))
	for _, ft := range fts {
		if ft.Node == nil {
			continue
		}
		t := FileTarget{
			ID:      string(ft.Node.StableID),
			DNSName: strOrNil(trimDot(ft.Node.Name)),
			Online:  ft.Node.Online != nil && *ft.Node.Online,
		}
		if ft.Node.Hostinfo.Valid() {
			t.HostName = ft.Node.Hostinfo.Hostname()
			t.OS = strOrNil(ft.Node.Hostinfo.OS())
		}
		if t.HostName == "" {
			t.HostName = ft.Node.ComputedName
		}
		out = append(out, t)
	}
	return out, nil
}

// SendFile sends the file at path to the peer with stable node id peerID.
// name is the file name the peer sees; empty means path's base name.
func (n *Node) SendFile(ctx context.Context, peerID, name, path string) error {
	if n.isClosed() {
		return ErrNotStarted
	}
	if peerID == "" {
		return errors.New("tailnet: peer id is required")
	}
	if name == "" {
		name = filepath.Base(path)
	}
	f, err := os.Open(path)
	if err != nil {
		return fmt.Errorf("tailnet: open %s: %w", path, err)
	}
	defer f.Close()
	fi, err := f.Stat()
	if err != nil {
		return fmt.Errorf("tailnet: stat %s: %w", path, err)
	}
	if !fi.Mode().IsRegular() {
		return fmt.Errorf("tailnet: %s is not a regular file", path)
	}
	if err := n.lc.PushFile(ctx, tailcfg.StableNodeID(peerID), fi.Size(), name, f); err != nil {
		return fmt.Errorf("tailnet: send file: %w", err)
	}
	return nil
}

// WaitingFiles lists received files not yet picked up. With wait > 0 it
// blocks (at second granularity) until at least one file is waiting.
func (n *Node) WaitingFiles(ctx context.Context, wait time.Duration) ([]WaitingFile, error) {
	if n.isClosed() {
		return nil, ErrNotStarted
	}
	wfs, err := n.lc.AwaitWaitingFiles(ctx, wait)
	if err != nil {
		return nil, fmt.Errorf("tailnet: waiting files: %w", err)
	}
	out := make([]WaitingFile, 0, len(wfs))
	for _, wf := range wfs {
		out = append(out, WaitingFile{Name: wf.Name, Size: wf.Size})
	}
	return out, nil
}

func validWaitingName(name string) error {
	if name == "" || name != filepath.Base(name) || name == "." || name == ".." || strings.ContainsAny(name, `/\`) {
		return fmt.Errorf("tailnet: invalid file name %q", name)
	}
	return nil
}

// ReceiveFile moves the waiting file name into destDir and returns its path.
// An existing file is never overwritten: "a.txt" becomes "a (1).txt".
func (n *Node) ReceiveFile(ctx context.Context, name, destDir string) (string, error) {
	if n.isClosed() {
		return "", ErrNotStarted
	}
	if err := validWaitingName(name); err != nil {
		return "", err
	}
	if err := os.MkdirAll(destDir, 0o700); err != nil {
		return "", fmt.Errorf("tailnet: create %s: %w", destDir, err)
	}
	rc, _, err := n.lc.GetWaitingFile(ctx, name)
	if err != nil {
		return "", fmt.Errorf("tailnet: get waiting file: %w", err)
	}
	defer rc.Close()
	dst, f, err := createUnique(destDir, name)
	if err != nil {
		return "", err
	}
	_, err = io.Copy(f, rc)
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		os.Remove(dst)
		return "", fmt.Errorf("tailnet: write %s: %w", dst, err)
	}
	if err := n.lc.DeleteWaitingFile(ctx, name); err != nil {
		return dst, fmt.Errorf("tailnet: delete waiting file: %w", err)
	}
	return dst, nil
}

// DeleteWaitingFile discards a waiting file.
func (n *Node) DeleteWaitingFile(ctx context.Context, name string) error {
	if n.isClosed() {
		return ErrNotStarted
	}
	if err := validWaitingName(name); err != nil {
		return err
	}
	if err := n.lc.DeleteWaitingFile(ctx, name); err != nil {
		return fmt.Errorf("tailnet: delete waiting file: %w", err)
	}
	return nil
}

// createUnique creates name in dir, or "base (n).ext" when it exists.
func createUnique(dir, name string) (string, *os.File, error) {
	ext := filepath.Ext(name)
	base := strings.TrimSuffix(name, ext)
	for i := 0; i < maxNameAttempts; i++ {
		candidate := name
		if i > 0 {
			candidate = base + " (" + strconv.Itoa(i) + ")" + ext
		}
		path := filepath.Join(dir, candidate)
		f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
		if err == nil {
			return path, f, nil
		}
		if !errors.Is(err, os.ErrExist) {
			return "", nil, fmt.Errorf("tailnet: create %s: %w", path, err)
		}
	}
	return "", nil, fmt.Errorf("tailnet: no free name for %q in %s", name, dir)
}
