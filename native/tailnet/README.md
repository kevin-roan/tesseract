# native/tailnet

Embedded tailnet node: a Go wrapper around `tailscale.com/tsnet` with a gomobile-compatible API, plus the
`tesseract-tailnet` CLI for desktop hosts. By default it uses Tailscale's hosted control plane with an interactive
login ([ADR 0017](../../docs/adr/0017-sign-in-with-tailscale.md)); a Headscale login server with auth keys still
works ([ADR 0014](../../docs/adr/0014-embedded-tailnet-and-tesseract-accounts.md), section 3).

```go
func Start(stateDir, controlURL, authKey, hostname string) error // controlURL "" = Tailscale; authKey "" = saved node or interactive login; on a running node it replaces dead sockets (call it when a suspended app resumes)
func Stop() error
func Login() error  // new interactive login; StatusJSON().authUrl carries the URL
func Logout() error // logout at the control server, wipe stateDir
func StatusJSON() string // TailnetStatus from @tesseract/protocol (authUrl, nodeId, selfUser, keyExpiry, peers[].id/userLoginName/tags)
func Forward(host string, port int) (int, error) // HTTP/WebSocket reverse proxy on 127.0.0.1; refuses /v1/auth/claim
func CloseForward(host string, port int)
func Serve(tailnetPort int, localAddr string) error
func WhoIs(remoteAddr string) string // TailnetWhoIs JSON; resolves loopback callers of Serve proxies
func Claim(host string, port int) (string, error) // POST /v1/auth/claim {mode:"tailnet"} from the node; {"status","body"} JSON
func FileTargets() (string, error)   // TailnetFileTarget[] JSON
func SendFile(peerID, name, path string) error
func WaitingFiles() (string, error)  // TailnetWaitingFile[] JSON
func ReceiveFile(name, destDir string) (string, error)
func DeleteWaitingFile(name string) error
```

- `tailnet.go`: the package-level API, one node per process.
- `internal/node`: the node itself (status, forwarders, serve listeners); tests run several.
- `cmd/tesseract-tailnet`: `up --state-dir D [--login-server URL] [--auth-key K] [--hostname H] [--serve PORT=ADDR ...]
  [--whois-socket PATH] [--taildrop-dir DIR] [--proxy]` prints one status JSON per line on stdout, logs on stderr, stops on
  SIGTERM/SIGINT. `--whois-socket` serves tailscaled-compatible `GET /localapi/v0/status` and
  `GET /localapi/v0/whois?addr=` (socket mode 0600); `--taildrop-dir` moves received files there. `--proxy` serves an
  HTTP proxy (absolute-form requests and `CONNECT`, plain HTTP only) to the tailnet's MagicDNS names on a random
  loopback port, printed on stdout as `proxy: 127.0.0.1:PORT`; it refuses `/v1/auth/claim` unless the request has
  `X-Tesseract-Proxy-Secret` equal to `TESSERACT_TAILNET_PROXY_SECRET`. Stdin lines:
  `login` (new login URL), `logout` (log out, wipe state, exit). `version` prints the build.

Log uploads to Tailscale are disabled. On Android, Taildrop gets a plain-filesystem store
(`internal/node/taildrop_android.go`), since Tailscale's is excluded from GOOS=android builds. Tailscale's log state goes to
`stateDir` there (`process_android.go`): an app process has no HOME, and without a writable directory Tailscale panics. Set `TESSERACT_TAILNET_VERBOSE=1` (library) or
`--verbose` (CLI) for backend logs on stderr.

## Build

Requires Go (see `go.mod`). Outputs are not committed.

| Script | Output |
|---|---|
| `scripts/build-desktop.sh [goos/goarch ...]` | `apps/electron/resources/bin/<linux\|mac\|win>-<x64\|arm64>/tesseract-tailnet[.exe]` |
| `scripts/build-android.sh` | `apps/mobile/modules/tesseract-tailnet/android/libs/tailnet.aar` (needs `ANDROID_HOME` with an NDK) |
| `scripts/build-ios.sh` | `apps/mobile/modules/tesseract-tailnet/ios/Tailnet.xcframework` (macOS + Xcode) |

The mobile scripts install `gomobile`/`gobind` into `$(go env GOPATH)/bin` when missing.

## Test

```sh
go vet ./... && go test ./...
```

The tests run an in-process control server, DERP and STUN (`internal/nodetest`) and
connect real nodes through them.
