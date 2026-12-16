package main

import "testing"

func TestServeFlags(t *testing.T) {
	var s serveFlags
	if err := s.Set("7701=127.0.0.1:7701"); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"7701", "x=127.0.0.1:1", "0=a:1", "70000=a:1", "7701="} {
		if err := s.Set(bad); err == nil {
			t.Fatalf("Set(%q) accepted", bad)
		}
	}
	if got := s.String(); got != "7701=127.0.0.1:7701" {
		t.Fatalf("String() = %q", got)
	}
}

func TestUpRejectsBadArgs(t *testing.T) {
	for _, args := range [][]string{{}, {"--state-dir", "/tmp/x", "extra"}, {"--nope"}} {
		if code := up(args); code != 2 {
			t.Fatalf("up(%v) = %d, want 2", args, code)
		}
	}
}
