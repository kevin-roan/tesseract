package node

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	_ "unsafe" // go:linkname

	"tailscale.com/feature/taildrop"
)

// Taildrop's file store is excluded from GOOS=android builds (Tailscale's
// app supplies a Storage Access Framework implementation), which leaves
// taildrop.newFileOps nil and panics on the first login. The embedded node
// stages files in its state directory like any other platform, so provide a
// plain filesystem implementation.
//
//go:linkname taildropNewFileOps tailscale.com/feature/taildrop.newFileOps
var taildropNewFileOps func(dir string) (taildrop.FileOps, error)

func init() {
	taildropNewFileOps = func(dir string) (taildrop.FileOps, error) {
		if dir == "" {
			return nil, errors.New("taildrop: empty root dir")
		}
		if err := os.MkdirAll(dir, 0o700); err != nil {
			return nil, fmt.Errorf("taildrop: mkdir %s: %w", dir, err)
		}
		return dirFileOps(dir), nil
	}
}

type dirFileOps string

func (d dirFileOps) join(name string) (string, error) {
	if name == "" || !filepath.IsLocal(name) || strings.ContainsRune(name, os.PathSeparator) {
		return "", taildrop.ErrInvalidFileName
	}
	return filepath.Join(string(d), name), nil
}

func (d dirFileOps) OpenWriter(name string, offset int64, perm os.FileMode) (io.WriteCloser, string, error) {
	path, err := d.join(name)
	if err != nil {
		return nil, "", err
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_RDWR, perm)
	if err != nil {
		return nil, "", err
	}
	if offset != 0 {
		end, err := f.Seek(0, io.SeekEnd)
		if err == nil && (offset < 0 || offset > end) {
			err = fmt.Errorf("offset %d out of range", offset)
		}
		if err == nil {
			_, err = f.Seek(offset, io.SeekStart)
		}
		if err == nil {
			err = f.Truncate(offset)
		}
		if err != nil {
			f.Close()
			return nil, "", err
		}
	}
	return f, path, nil
}

func (d dirFileOps) Remove(name string) error {
	path, err := d.join(name)
	if err != nil {
		return err
	}
	return os.Remove(path)
}

func (d dirFileOps) Rename(oldPath, newName string) (string, error) {
	if _, err := d.join(newName); err != nil {
		return "", err
	}
	ext := filepath.Ext(newName)
	base := strings.TrimSuffix(newName, ext)
	for i := 0; i < maxNameAttempts; i++ {
		candidate := newName
		if i > 0 {
			candidate = base + " (" + strconv.Itoa(i) + ")" + ext
		}
		dst := filepath.Join(string(d), candidate)
		if _, err := os.Lstat(dst); errors.Is(err, fs.ErrNotExist) {
			if err := os.Rename(oldPath, dst); err != nil {
				return "", err
			}
			return dst, nil
		}
	}
	return "", fmt.Errorf("taildrop: no free name for %q", newName)
}

func (d dirFileOps) ListFiles() ([]string, error) {
	entries, err := os.ReadDir(string(d))
	if err != nil {
		return nil, err
	}
	var names []string
	for _, e := range entries {
		if e.Type().IsRegular() {
			names = append(names, e.Name())
		}
	}
	return names, nil
}

func (d dirFileOps) Stat(name string) (fs.FileInfo, error) {
	path, err := d.join(name)
	if err != nil {
		return nil, err
	}
	return os.Stat(path)
}

func (d dirFileOps) OpenReader(name string) (io.ReadCloser, error) {
	path, err := d.join(name)
	if err != nil {
		return nil, err
	}
	return os.Open(path)
}
