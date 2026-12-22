package node

import "os"

// prepareProcess gives tailscale a writable directory for its log state. An
// Android app has no HOME, runs in "/" and cannot write to the default temp
// directory, so logpolicy.LogsDir finds no place on its own and panics, which
// kills the app as soon as a node starts.
func prepareProcess(stateDir string) error {
	return os.Setenv("TS_LOGS_DIR", stateDir)
}
