# ADR 0017: Sign in with Tailscale

- **Status:** Accepted
- **Date:** 2026-12-01
- **Supersedes in part:** [ADR 0016](0016-zero-setup-tesseract-network.md) (default network and sign-in),
  [ADR 0014](0014-embedded-tailnet-and-tesseract-accounts.md) (Headscale as the default control server)

## Context

ADR 0014/0016 got the embedded `tsnet` node into the phone and the desktop, but the network behind it needs a server
we host: Headscale plus the Tesseract account service. Neither has a domain yet, so a regular user still ends up
installing the Tailscale app or scanning a QR code.

The goal stays the same: **install, sign in, the phone controls the sandbox and the desktop host.** No Tailscale app,
no server we run, no QR code.

## Decision

The embedded node talks to **Tailscale's hosted control plane** and the user signs in **interactively** on
Tailscale's login page (Google, Apple, Microsoft, GitHub, ...). Signing in with the same identity on phone and
desktop puts both in the same personal tailnet, so they see each other. This is the default "Tesseract Network" for
regular users.

The Headscale / account-service path (ADR 0014/0016: `apps/account`, claim assertions, `infra/headscale`) stays as an
optional self-hosted mode. Its account UI is hidden unless an explicit, non-placeholder account URL is configured
(`isPlaceholderAccountUrl`). The existing Tailscale modes (system Tailscale app, sandbox sidecar with `TS_AUTHKEY`)
keep working.

### 1. Native node (`native/tailnet`)

- `Start(stateDir, controlURL, authKey, hostname)`: `controlURL ""` (`TAILNET_DEFAULT_CONTROL_URL`) means
  `https://controlplane.tailscale.com` (`TAILSCALE_CONTROL_URL`, reported as `loginServer`). With no auth key and no
  saved node the node logs in interactively: the status is `needs_login` with `authUrl` set. When the node needs a
  login and has no URL (after a key expiry, say) it asks for one by itself, at most every 30 s. `Start` with the same
  parameters is a no-op while starting, running or waiting for a login.
- `Login()` restarts the interactive login (no-op while running); `Logout()` logs out at the control server and wipes
  the state directory.
- `StatusJSON()` adds `authUrl`, `nodeId`, `selfUser { loginName, displayName, profilePicUrl? } | null` (null for tagged nodes) and
  `keyExpiry`; each peer adds `id` (stable node id), `userLoginName` (null when tagged) and `tags`
  (`TailnetStatusSchema`, `TailnetPeerSchema`, `TailnetUserSchema`).
- `WhoIs(remoteAddr) string`: `{ user, node: { id, name, hostName, tags } }` (`TailnetWhoIsSchema`). The node records,
  for each connection its `Serve` proxies, the loopback address it dials the local daemon from, so the daemon's
  `127.0.0.1:port` caller resolves to the tailnet peer.
- Taildrop: `FileTargets()`, `SendFile(peerId, name, path)`, `WaitingFiles()`, `ReceiveFile(name, destDir)` (never
  overwrites: `a (1).txt`), `DeleteWaitingFile(name)`. Received files are staged in the state directory. GOOS=android
  gets a plain-filesystem Taildrop store (Tailscale's own is excluded there in favour of SAF).
- CLI `tesseract-tailnet up`: no `--login-server` = Tailscale; `--whois-socket PATH` serves a tailscaled-compatible
  `GET /localapi/v0/status` and `GET /localapi/v0/whois?addr=` on a 0600 unix socket, so the controller's
  `IdentityService` uses it unchanged; `--taildrop-dir DIR` moves received files there (desktop default
  `~/Downloads/Tesseract`, `TAILDROP_DIR_NAME`). Stdin lines `login` / `logout` drive the login.
- `Forward(host, port)` is an HTTP reverse proxy on `127.0.0.1:<random>` (WebSocket upgrades pass through) that
  answers `403 claim_forbidden` for `/v1/auth/claim` and any spelling of it (`ClaimPath`). Every app on the phone can
  open that loopback port, and the controller would see the phone's node as the caller. `Claim(host, port)` posts
  `{ mode: "tailnet" }` from the node itself over the tailnet (no local socket) and returns `{ status, body }`; the
  phone's tailnet claims only go through it (`claim` in the native module, `tailnetClaimFetch`).

### 2. Controllers: same owner = paired

`POST /v1/auth/claim` with an empty body or `{ mode: "tailnet" }` (`parseClaimRequest`) resolves the caller by
whois (sandbox: the tailscale LocalAPI sidecar; host shell / workspace: `TESSERACT_TAILNET_WHOIS_SOCKET`, else the
system tailscaled: its LocalAPI socket on Linux, its CLI `status --json` / `whois --json` on macOS (the Tailscale app
has no socket at a known path) and Windows (`systemTailscaleCli`)). It issues a per-device token only when the caller's user loginName equals the controller's own
tailnet owner, the caller node is untagged and is not the controller itself; otherwise 403 `wrong_account`, and 404
`claim_disabled` without an identity source. `TESSERACT_TAILNET_AUTOPAIR=0` turns it off. `GET /v1/health` adds
`service` and `name` so the phone can recognise Tesseract machines among peers on `CLAIM_SERVICE_PORTS`
(7700 sandbox, 7701 host shell, 7702 host workspace; `describeServiceHealth`).

Owning the tailnet identity is the credential: anyone who can sign in as the owner can already reach every port of
every node, so a claim adds no new trust. Tagged nodes and shared-in nodes of other users never pair automatically;
the QR code path remains for them.

### 3. Desktop and phone

- Desktop: "Sign in with Tailscale" opens `authUrl` with `shell.openExternal`; the node keeps its state in
  `userData/tailnet`. It runs when system Tailscale is not detected (or when forced on). The sandbox's `tailscale` mode
  starts its sidecar without `TS_AUTHKEY` when no key is saved and shows "Approve sandbox" with the sidecar's AuthURL.
- Phone: "Continue with Tailscale" opens `authUrl` with `expo-web-browser`, then lists online, untagged peers of the
  same user, probes the controller ports, auto-claims and saves the machines like a QR pairing. Sign-out logs out and
  forgets the claimed tokens. QR pairing stays under "Pair manually".

## Consequences and open points

- **Tailscale terms.** Personal tailnets are free for personal use within Tailscale's plan limits; we depend on the
  hosted control plane and its terms for consumer use. Client log uploads stay disabled (`--no-logs-no-support`
  equivalent), which also means no Tailscale support for these nodes.
- **Key expiry.** Tailscale node keys expire after 180 days by default. The status then turns `needs_login` with a
  fresh `authUrl`; the apps show a re-login state. `keyExpiry` lets the UI warn ahead of time.
- **App Review.** Review needs a working Tailscale login (a test Google/GitHub identity with a desktop host signed
  in), documented in the review notes; the App Store demo account is out of scope here.
- **Taildrop** needs the file-sharing capability, on by default in personal tailnets; it only targets the user's own
  devices, and admins can disable it.
- **iOS** builds of the native library need macOS (`build-ios.sh`).
- **Desktop reach.** The app's node can be on another tailnet than the computer's own Tailscale, and the OS has no
  route to it. `up --proxy` serves an HTTP proxy to the node's MagicDNS names on loopback; the desktop app sends its
  own `fetch`, `WebSocket` and Chromium traffic for that suffix (plain HTTP only) through it, and looks for machines
  on both tailnets. Like the forwards, the proxy refuses the claim route, except with a per-run secret only the app's
  main process has. The `tesseract` CLI does not use it.
- **Phone apps and loopback.** Any app on the phone can reach the node's loopback forwards. They refuse the claim
  route, so another app cannot get a device token as the phone; endpoints behind a forward still need a token. Native
  binaries built before `Claim` keep the raw TCP forwards and cannot auto-claim (the module reports "update the app").
