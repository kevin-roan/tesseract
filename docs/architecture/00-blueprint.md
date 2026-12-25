# Tesseract — System Blueprint (v1 contract)

This file is the **single source of truth** for names, paths, ports, environment
variables and the controller protocol. Every component (mobile app, client SDK,
controller, sandbox image, compose stack, docs) is built against it. If an
implementation must deviate, update this file in the same change.

## 1. What we are building

A phone-controlled, sandboxed development machine.

```text
 ┌──────────────────────┐      Tailscale (WireGuard, tailnet only)
 │  Mobile app (Expo)   │ ─────────────────────────────────────────────┐
 │  apps/mobile         │                                              │
 └──────────────────────┘                                              ▼
                                  HOST (infrastructure only: Docker + disk)
                                  ┌──────────────────────────────────────────────┐
                                  │ compose project "tesseract" (default)           │
                                  │                                              │
                                  │  ┌───────────────┐  shared network namespace │
                                  │  │ tailscale     │◄───────────────┐          │
                                  │  │ (sidecar,     │  serve :443 ──►│          │
                                  │  │  userspace)   │  tcp  :5901 ──►│          │
                                  │  └───────────────┘                │          │
                                  │  ┌────────────────────────────────┴───────┐  │
                                  │  │ sandbox (Debian trixie)                │  │
                                  │  │  supervisord (runs as dev)             │  │
                                  │  │   ├─ Xvnc :1  (TigerVNC, rfb 5901)     │  │
                                  │  │   ├─ openbox (window manager)          │  │
                                  │  │   ├─ tesseract-controller :7700           │  │
                                  │  │   │    REST + WS + /ui (xterm, noVNC)  │  │
                                  │  │   └─ wine prefix init (oneshot)        │  │
                                  │  │  Claude Code, git, node, bun, python,  │  │
                                  │  │  JDK 17, Android SDK, wine, electron   │  │
                                  │  │  /workspace (volume)  /home/dev (vol)  │  │
                                  │  └────────────────────────────────────────┘  │
                                  │  ┌───────────────┐ (optional overlay file)   │
                                  │  │ docker (dind) │ DOCKER_HOST for sandbox   │
                                  │  └───────────────┘                           │
                                  └──────────────────────────────────────────────┘
```

* The **sandbox is the development machine**; the host only runs Docker.
* The **controller** is the only network-facing service. Everything the phone
  does (status, terminal, Claude, builds, VNC) goes through it.
* **Tailscale** is the only transport. Nothing is published on host interfaces
  in the default mode.
* Opt-in **host shell** (§4.3, §5.7): `tesseract-controller host serve`, run on the host
  itself (not in the sandbox), gives the phone a PTY on the host over the host's own
  Tailscale address. It needs the host token (paired once), or a device token from a claim; the sandbox never holds either.

## 2. Monorepo layout

Package manager: **bun** workspaces (`bunfig.toml` → `linker = "hoisted"`, required by
React Native/Metro). TypeScript `~6.0`. No build step for internal packages:
they export TypeScript source (`exports: { ".": "./src/index.ts" }`).

```text
/
├── apps/
│   ├── mobile/          @tesseract/mobile      Expo SDK 56 / RN 0.85 / expo-router (existing app)
│   ├── controller/      @tesseract/controller  Bun + Hono daemon that runs INSIDE the sandbox
│   ├── desktop/         Tesseract GTK4/libadwaita app (Python, dev.tesseract.Desktop): the visual reference
│   ├── account/         @tesseract/account     Bun + Hono account service (Tesseract Network, ADR 0014, §13)
│   └── electron/        @tesseract/electron  Tesseract desktop app (Electron 44, React 19): setup wizard,
│                                            sandbox stack control, host Android emulator, `tesseract` CLI (§12)
├── packages/
│   ├── protocol/        @tesseract/protocol    zod v4 schemas + types + route helpers (the wire contract);
│   │                                        subpath exports ./bridge (zod-free) and ./fixtures
│   └── client/          @tesseract/client      typed REST/WS client used by mobile (runs in RN, browser, Bun)
├── native/
│   └── tailnet/         Go module wrapping tsnet: gomobile library for the phone + `tesseract-tailnet` CLI (§13)
├── infra/
│   ├── docker/account/  account service image
│   ├── headscale/       Headscale + account service stack (Tesseract Network control plane, §13)
│   ├── docker/sandbox/  Dockerfile + rootfs/ (supervisord confs, entrypoint, helpers, templates, openbox)
│   ├── compose/         compose.yml, compose.tailscale.yml, compose.tesseract-net.yml, compose.local.yml, compose.dind.yml,
│   │                    compose.tailscale-api.yml, compose.tailscale-api-sidecar.yml,
│   │                    tailscale/serve.json, .env.example
│   ├── scripts/sandbox  operator CLI (bash): up|down|restart|logs|shell|pair|status|doctor|build|ps|config|help
│   ├── tests/           bats suites for the operator CLI, rootfs scripts and compose files (run in docker)
│   └── e2e/             end-to-end suite (bun test + harness `run`) against an isolated local stack
├── examples/
│   └── electron-hello/  tiny Electron + electron-builder app used for e2e build tests
│                        (NOT a workspace member — never installed on the host)
├── docs/                architecture/, adr/, runbooks/, archive/, electron/ (desktop app specs + conventions)
├── SPEC.md              operating spec for the agent that runs inside the sandbox
├── package.json         workspaces + root scripts
├── bunfig.toml
└── tsconfig.base.json   shared compiler options for non-Expo packages
```

Root scripts: `bun run typecheck`, `bun run test`, `bun run lint` (fan out with
`bun run --filter '*'`), `bun run mobile`, `bun run controller:dev`,
`bun run controller:build`, `bun run sandbox <cmd>`, `bun run test:infra` (§11),
`bun run e2e` (§11), `bun run host <cmd>` (§7), and the desktop app shortcuts
`bun run electron` (dev), `electron:build`, `electron:e2e`, `electron:dist`, `electron:smoke` (§12).

Every workspace package has `typecheck` and `test` scripts. Adding a dependency
from an automated agent MUST go through `flock /tmp/tesseract-bun-install.lock bun add …`
(run inside the package directory) so parallel installs never race.

## 3. Fixed names, ports, paths

| Thing | Value |
|---|---|
| Compose project | `tesseract` (`TESSERACT_COMPOSE_PROJECT`; containers `<project>-<service>-1`) |
| Named volumes | `<prefix>-workspace`, `<prefix>-home`, `<prefix>-tailscale`, `<prefix>-tailscale-run` (sidecar LocalAPI socket, `--tailscale-api` only), `<prefix>-dind-certs`, `<prefix>-dind-data`; prefix = `TESSERACT_VOLUME_PREFIX`, default the project name (so `tesseract-*`) |
| Image | `tesseract/sandbox:latest` (`TESSERACT_IMAGE`) |
| Sandbox service / container hostname | `sandbox` (tailscale mode: the sidecar's hostname `TESSERACT_HOSTNAME`, because it joins the sidecar's network namespace) |
| Tailscale node hostname (default) | `tesseract-sandbox` (`TESSERACT_HOSTNAME`, also `TESSERACT_SANDBOX_ID`) |
| Controller listen | `0.0.0.0:7700` inside the sandbox netns (`TESSERACT_PORT`) |
| Host ports (local, host-tailscale) | `7700`, `5901` on `TESSERACT_BIND_ADDR` only (`TESSERACT_CONTROLLER_HOST_PORT`, `TESSERACT_VNC_HOST_PORT`) |
| X display | `:1` (`TESSERACT_DISPLAY`), default geometry `1600x900` (`TESSERACT_DISPLAY_GEOMETRY`) |
| VNC (RFB) | TCP `5901`, VncAuth (`TESSERACT_VNC_PASSWORD`; hash `/home/dev/.vnc/passwd`, generated plaintext `/home/dev/.vnc/password` 0600) |
| Tailscale LocalAPI socket (opt-in) | `/run/tailscale/tailscaled.sock` in the sandbox (`TESSERACT_TAILSCALE_SOCKET`), read-only mount of the host's `/var/run/tailscale` or the sidecar's `<prefix>-tailscale-run` volume (§9) |
| Per-start secrets | `/run/tesseract/controller.env` (0600, dev): VNC password and, if set, `TESSERACT_TOKEN`; read only by `tesseract-controller-run` |
| supervisord | socket `/run/supervisor/supervisor.sock` (0700, dev), logs `/workspace/.agent/logs/supervisor/` |
| Sandbox user | `dev` (uid/gid `1000` by default, build args `DEV_UID`/`DEV_GID`) |
| Workspace | `/workspace` (volume `<prefix>-workspace`) |
| Projects | `/workspace/projects/<projectId>` |
| Artifacts | `/workspace/artifacts/<project>-<platform>-<profile>-<version>.<ext>` for builds, `/workspace/artifacts/<file name>` for shared files (`-2`, `-3`… before the extension on collision) |
| Uploads | `/workspace/.tesseract/uploads/<uploadId>/<sanitized name>` (dirs 0700, files 0600; `POST /v1/uploads`), rows and files older than 30 days removed at startup |
| Agent memory | `/workspace/.agent/` (§6.4, SPEC.md) |
| Controller data | `/workspace/.agent/controller/` (`TESSERACT_DATA_DIR`, 0700) → `state.db`, `token`, `logs/`, `sync/` (baselines, `blobs/`, `backups/`, `staging/`), `deploys/` (`<deployId>.tar.gz` bundles), `claude-import.json` |
| Claude credentials | the host's `~/.claude` bind-mounted at `/home/dev/.claude` (`CLAUDE_CONFIG_DIR`): login (`.credentials.json`), settings, CLAUDE.md; the host's Claude Max subscription login. On macOS the login lives in the keychain, not in `.credentials.json`, so a Mac host passes a long-lived `CLAUDE_CODE_OAUTH_TOKEN` (`claude setup-token` on the Mac; `tesseract server install --claude-token`, §7.2) to the sandbox instead |
| Claude accounts | primary account `claude` = the dir above; each `TESSERACT_HOST_CLAUDE_ACCOUNTS` name `<n>` adds the host's `~/.claude-<n>` (what `CLAUDE_CONFIG_DIR=~/.claude-<n> claude` uses on the host) bind-mounted at `/home/dev/.claude-<n>`, account id `claude-<n>`, global config `<dir>/.claude.json`. Live bind mounts, never copies: token refreshes by either side stay valid for both. The controller writes into these dirs only to copy a chat into another account when the user asks (`POST /v1/sessions/:id/copy`, below); the default account and per-project picks live in `state.db` |
| Home | `/home/dev` (volume `<prefix>-home`: wine prefix, caches; `.claude` is the host bind mount above) |
| Wine prefix | `/home/dev/.wine` (`WINEPREFIX`), `WINEARCH=win64`, `WINEDEBUG=-all` |
| Android SDK | `/opt/android-sdk` (`ANDROID_HOME`, `ANDROID_SDK_ROOT`, owned by `dev`); with `TESSERACT_HOST_ANDROID_SDK` the host's SDK, read-only, in its place |
| Gradle read-only cache | with `TESSERACT_HOST_GRADLE_CACHE`: the host's Gradle `caches/` at `/opt/gradle-ro-cache` (read-only, `GRADLE_RO_DEP_CACHE`); the writable Gradle home stays `/home/dev/.gradle` |
| Java | `/opt/java/openjdk` (Temurin 17, `JAVA_HOME`) |
| Controller binary | `/usr/local/bin/tesseract-controller` (built with `bun build --compile`) |
| Browser pages | `/ui/terminal`, `/ui/vnc` (controller), `/ui/android` and `/ui/ios` (host shell daemon, one shared page script `device.ts`), `/ui/desktop` (host shell daemon, `desktop.ts`); their bundled assets are served at root paths (`/chunk-<hash>.js`, `.css`) |
| Mobile app id | iOS bundle id and Android package `com.kevinroan.tesseract` (development build `com.kevinroan.tesseract.dev`); iOS app group `group.com.kevinroan.tesseract` (shared with the widget/Live Activity and share extensions); URL scheme `tesseract`; EAS owner and project id set by `eas init` (`owner`, `extra.eas.projectId` in `app.json`) |
| Mobile deep link | `tesseract://pair?url=<encoded base url>&token=<token>&name=<label>`; host shell: `tesseract://host?url=…&token=<host token>&name=<host name>` |
| Host shell daemon | `tesseract-controller host serve` on the host, `<host Tailscale IPv4>:7701` (macOS: `127.0.0.1:7701` behind `tailscale serve`, because the macOS app's serve proxy cannot reach the Mac's own tailnet IP) (`HOST_SHELL_PORT`, `TESSERACT_HOST_SHELL_PORT`); only loopback or `100.64.0.0/10` binds |
| Host workspace controller ("direct access", the default machine, ADR 0015) | `tesseract-controller host workspace serve` on the host (no sandbox), `<host Tailscale IPv4>:7702` (`127.0.0.1` without Tailscale; `serve.pid`/`serve.bind` in its data dir record the running one, which `pair` and `stop` trust only while it holds `serve.lock`; a second `serve` exits 3; `pair --json` adds `running: { bind, port, publicUrl } \| null`; `removed-projects.json` there lists what the user removed) (`HOST_WORKSPACE_PORT`, `TESSERACT_HOST_WORKSPACE_PORT`), same bind rules as the host shell daemon; workspace `$XDG_DATA_HOME/tesseract/host-workspace` (default `~/.local/share/…`, `TESSERACT_HOST_WORKSPACE`) whose `projects/<id>` are symlinks to host repositories, linked automatically from Claude Code chats (`TESSERACT_AUTO_PROJECTS`, §4.1, ADR 0018) or by hand (`POST /v1/projects` with `path`; legacy `tesseract --unsafe-repo`, §7.1); phones reach it over Tailscale only; started detached by the CLI, log `<desktop user data>/logs/host-workspace.log`; paired as a normal `tesseract://pair` connection named `<host> (host)` |
| Headless server install | `~/.tesseract/{bin,sandbox}` (`./setup-server.sh` on the server, or `infra/scripts/deploy-mac` from the dev box); host shell service LaunchAgent `dev.tesseract.host-shell` (logs `~/Library/Logs/Tesseract/`) or systemd user unit `tesseract-host-shell.service` (§7.2) |
| Project run config | `tesseract.json` in a project root (or a monorepo package): `{ "android": { "reversePorts": [<port>…] } }`, `adb reverse tcp:P tcp:P` before `*-android` runs ([app-runs-and-emulator.md](app-runs-and-emulator.md) §1.5) |
| Emulator on another computer | `tesseract-controller host android link <tesseract://pair link \| url --token t>` / `unlink` / `status` on that computer stores `androidLink` in its host shell state; a running `host serve` follows it ([app-runs-and-emulator.md](app-runs-and-emulator.md) §2.6) |
| ADB tunnel | `127.0.0.1:15555` in the sandbox (`DEFAULT_ADB_TUNNEL_PORT`, `TESSERACT_ADB_TUNNEL_PORT`), adb serial `127.0.0.1:15555`; open only while the host emulator is linked and `running` ([app-runs-and-emulator.md](app-runs-and-emulator.md) §2.3). Shared host emulators (`TESSERACT_ANDROID_SHARE_EMULATORS`): `emulator-<n>` → `127.0.0.1:<15555 + 1 + (n − 5554)/2>` (`sharedEmulatorTunnelPort`), e.g. `emulator-5556` → `127.0.0.1:15557` |
| Host Android emulator | console `5554`, adbd `5555` (`DEFAULT_EMULATOR_PORT`, `TESSERACT_EMULATOR_PORT`); adb serial `127.0.0.1:<bridge port>` in `netns` isolation (`TESSERACT_EMULATOR_ADB_PORT`), `emulator-<port>` for a plain (`none` or adopted non-isolated) emulator |
| Desktop renderer dev server | `http://127.0.0.1:4545` (`RENDERER_DEV_PORT`, `strictPort`, dev and preview); never the Electron/Vite defaults |
| Desktop app id / deep link | `dev.tesseract.Desktop`; `tesseract://<page>[?…]`, `tesseract://preferences/<section>`, `tesseract://onboarding/<step>`, `tesseract://pair`, … (§12.3) |
| Server containers | `tesseract-ct-<name>` (sysbox-runc, image `tesseract/server:1`, network `tesseract-ct-<name>`, volume `tesseract-ct-<name>-docker`), connector `tesseract-ct-<name>-tunnel`; route state `$TESSERACT_STATE_DIR/containers.json`; tailnet tag `tag:tesseract-server` ([server-containers.md](server-containers.md), ADR 0011); per-container deploy policy `autoDeploy` (default off) in the same `containers.json` |
| Sandbox deploys | queue on the sandbox controller (`dep_` ids, bundles `$TESSERACT_DATA_DIR/deploys/<id>.tar.gz`), run by the desktop host into an existing `tesseract-ct-<name>` or, with `create`, a new one the host user approves: app dir `/srv/tesseract/apps/<app>` inside the container, compose project `<app>` or image `tesseract-app/<app>:latest` + container `<app>` on the container's inner Docker daemon ([server-containers.md](server-containers.md#sandbox-deploys), ADR 0013) |
| macOS container VM | Colima profile `tesseract`, Docker context `colima-tesseract`; config `<colima home>/tesseract/colima.yaml` (colima home = `$COLIMA_HOME`, else `~/.colima`); defaults 6 CPUs, 5 GiB memory, 120 GiB disk, `vmType: vz`, `mountType: virtiofs`, arch `aarch64` (Intel `x86_64`), Rosetta + binfmt on arm64; mounts `~` (writable) and the sandbox context read-only when outside `~`; runtime `sysbox-runc` (`/usr/bin/sysbox-runc`) declared in `colima.yaml`, Sysbox (`sysbox-ce`, pinned, sha256-checked) installed by its `provision` script (waits for guest DNS, retries apt and the download), which carries the `tesseract-managed` marker that identifies the file (Colima strips comments); `sshConfig: false`. Sysbox counts as ready only when `docker info` lists `sysbox-runc` and `colima ssh -p tesseract -- systemctl is-active sysbox-mgr sysbox-fs` reports both active; otherwise setup re-runs the provision script (`colima ssh -p tesseract -- sudo sh -s`). A `Broken` VM is shown as stopped and force-stopped (`colima stop -f tesseract`) before start. Containers action `setup-vm` (`ContainersActionKey`) when Sysbox is missing; new server containers default to `--memory 1024`. macOS only (ADR 0012) |
| Host shell state | `$XDG_CONFIG_HOME/tesseract/host-shell/state.json` (default `~/.config/…`, `TESSERACT_HOST_SHELL_DIR`; dir 0700, file 0600): host token, `androidLink` (sandbox URL + token), `androidStream` (the `AndroidStreamSettings` fields changed from the defaults; invalid fields fall back to them), `iosLink` (sandbox URL + token of the iOS link), `iosApprovedBundles` (sha256 of sandbox simulator builds the user approved, at most 100), `iosStream` (the `IosStreamSettings` fields changed from the defaults; invalid fields fall back to them), `toolchain` (`androidSdkRoot` and `javaHome` saved through `PUT /v1/android/toolchain`; absent = automatic) |

`projectId` = directory name under `/workspace/projects`, must match
`^[a-z0-9][a-z0-9._-]{0,63}$` (case-insensitive input is lower-cased). Paths are
always resolved (`realpath`) and verified to stay under the workspace.

Installs from before the rename to Tesseract are migrated once, by `bun run sandbox` (env
file on every command; stack on `up`), the desktop app's sandbox start and `tesseract server install`:
legacy env keys become `TESSERACT_*` (original kept as `<env file>.legacy-backup`; old default
project/prefix/image values become the `tesseract` ones, the hostname is kept), the legacy project
is stopped (`down`, volumes kept) and its volumes (all but `tailscale-run`) are moved to missing
`tesseract-*` ones (copied, then the old one removed), once per prefix (marker `$XDG_STATE_HOME/tesseract/legacy-volumes.<prefix>.migrated`, default
`~/.local/state/…`); only for the default project and prefix, never with
`TESSERACT_SKIP_LEGACY_MIGRATION=1`. The old image is never reused: its controller only speaks
the old names, so the new image is built. The desktop app, the `tesseract` CLI, the host shell
daemon and the sandbox entrypoint each copy or move their own legacy dirs once. Details and the
manual steps: [rebrand-migration.md](../runbooks/rebrand-migration.md). The mobile app and the
controller are upgraded together (renamed deep-link scheme and in-page message names).

## 4. Environment variables

### 4.1 Controller

| Var | Default | Meaning |
|---|---|---|
| `TESSERACT_RUNTIME` | `sandbox` | `sandbox` \| `host`. `host` (the host workspace controller, §3): `projects/<id>` may be symlinks to any directory, `POST /v1/projects` creates, clones or links real folders (§5) and `/v1/projects/:id/sync*` writes are 400, `DELETE /v1/projects/:id` moves only the link (no sync-back checks); reported as `runtime` on `Health`, `SandboxStatus` and every `Project` |
| `TESSERACT_LOCAL_SANDBOX_ENV_FILE` | `<desktop user data>/sandbox/.env` (`TESSERACT_USER_DATA`, else `~/.config/Tesseract`, `~/Library/Application Support/Tesseract`, `%APPDATA%\Tesseract`) | `host` runtime: the env file of this computer's sandbox stack, read on each `GET /v1/health` for `localSandbox` |
| `TESSERACT_PROJECTS_ROOT` | `~/Projects` when it exists, else `~/tesseract` | `host` runtime: absolute folder in which `POST /v1/projects` creates and clones projects (`<root>/<id>`) |
| `TESSERACT_TAILDROP_DIR` | `~/Downloads/Tesseract` | `host` runtime: absolute folder listed by `GET /v1/received`; the desktop app sets it to the folder its embedded node saves Taildrop files in |
| `TESSERACT_AUTO_PROJECTS` | on (`host` runtime) | `host` runtime: at start and every 30 s, links the folders Claude Code chats ran in as projects (`source: "claude"`, ADR 0018). For each distinct transcript cwd of every Claude account (`<configDir>/projects/*/*.jsonl` written in the last 30 days, so folders whose chats are all older stay unlinked until Claude is used there again; only the first 64 KiB, each file read once, chat dirs listed again only when their mtime changes) that exists inside the home or `TESSERACT_PROJECTS_ROOT`: skipped when it already belongs to a project (innermost link, or the monorepo root rule of `GET /v1/sessions`); else the nearest folder with `.git` (not above that root, not the home) or the cwd itself is linked as `projects/<id>` (id from the folder name, `-2`, `-3`, … on collision, repositories first then by path), publishing `project.updated`. Never links `/`, the home, the projects root, the workspace, a Claude config dir, a temp dir, a plain folder holding linked projects, or a path in `removed-projects.json`. `0`/`off`/`false`/`no` turns it off; ignored on the `sandbox` runtime |
| `TESSERACT_HOST` | `0.0.0.0` | bind address |
| `TESSERACT_PORT` | `7700` | HTTP/WS port (`0` = ephemeral, tests) |
| `TESSERACT_WORKSPACE` | `/workspace` | workspace root |
| `TESSERACT_DATA_DIR` | `$TESSERACT_WORKSPACE/.agent/controller` | sqlite, token, logs |
| `TESSERACT_TOKEN` | — | bearer token; if unset, read `TESSERACT_TOKEN_FILE`. When set, it is also written to `TESSERACT_TOKEN_FILE` so the in-sandbox CLI works without the variable |
| `TESSERACT_TOKEN_FILE` | `$TESSERACT_DATA_DIR/token` | generated on first start (32 random bytes, base64url, mode 0600) |
| `TESSERACT_PUBLIC_URL` | `http://127.0.0.1:$TESSERACT_PORT` | URL the phone should use (tailscale: `https://<host>.<tailnet>.ts.net`) — used for pairing links only |
| `TESSERACT_DISPLAY` | `:1` | X display for GUI processes/screenshots |
| `TESSERACT_VNC_HOST` / `TESSERACT_VNC_PORT` | `127.0.0.1` / `5901` | RFB target for the WS bridge |
| `TESSERACT_VNC_PASSWORD` | — | returned to authenticated clients so noVNC can log in |
| `TESSERACT_CHROMIUM_DEBUG_PORT` | `9222` | Chromium DevTools port on `127.0.0.1` read by `GET /v1/display/browser`; `/etc/chromium.d/tesseract` starts Chromium with `--remote-debugging-address=127.0.0.1 --remote-debugging-port=$TESSERACT_CHROMIUM_DEBUG_PORT --user-data-dir=$HOME/.config/chromium-tesseract` (Chromium 136+ refuses remote debugging on the default profile) |
| `TESSERACT_CLAUDE_BIN` | `claude` | Claude Code executable |
| `TESSERACT_CODEX_BIN`, `TESSERACT_OPENCODE_BIN`, `TESSERACT_ANTIGRAVITY_BIN`, `TESSERACT_CURSOR_BIN` | `codex`, `opencode`, `agy`, `cursor-agent` | the other agents' executables. A provider's own `binaryPath` wins. A name is looked up on `PATH`, then where installers put it (`~/.local/bin`, `~/.opencode/bin`, `~/.bun/bin`, npm prefixes, nvm, …); a path is only that file |
| `TESSERACT_CLAUDE_PERMISSION_MODE` | `bypassPermissions` | passed to headless Claude runs (the container is the boundary) |
| `TESSERACT_CLAUDE_ACCOUNTS` | — | extra Claude accounts, names separated by commas or spaces (`work,personal`, each `[a-z0-9][a-z0-9_-]{0,31}`): `<n>` → `$HOME/.claude-<n>`, or `<n>=/abs/path`, id `claude-<n>`. Set by `infra/scripts/sandbox` from the mounted `TESSERACT_HOST_CLAUDE_ACCOUNTS`. Unset or `auto` on the `host` runtime: every signed-in `$HOME/.claude-<n>` (a `.credentials.json` with a claude.ai refresh token and a `.claude.json` with `oauthAccount`), found again on access (at most every 2 s), so a new `claude-<n>` login appears without a restart |
| `CLAUDE_CONFIG_DIR` | `$HOME/.claude` | Claude Code config dir of the primary account; `GET /v1/usage` and `GET /v1/sessions` read the `projects/<encoded-cwd>/<sessionId>.jsonl` transcripts and `sessions/<pid>.json` of every account's dir; a missing dir means no usage. `/v1/claude/*` read and write its `.credentials.json` and `settings.json`, and the global config `$CLAUDE_CONFIG_DIR/.claude.json` when the variable is set, else `$HOME/.claude.json` (Claude Code's rule) |
| `CLAUDE_CODE_OAUTH_TOKEN` / `ANTHROPIC_API_KEY` | — | not configured by the stack (Claude auth is the host's Max login only); if set manually anyway, `GET /v1/claude/auth` still reports them (`sources`, `oauthTokenFromEnv`) and children inherit them as usual |
| `TESSERACT_SANDBOX_ID` | container hostname | identity shown in the app |
| `TESSERACT_TAILSCALE_SOCKET` | `/run/tailscale/tailscaled.sock` | tailscaled LocalAPI socket for `GET /v1/identity`; missing socket = Tailscale identity unavailable |
| `TESSERACT_NET_DOMAIN` | — | set by the tesseract-net compose mode only: marks a Headscale node (serve headers ignored, Taildrop unavailable, self node named `<TESSERACT_SANDBOX_ID>.<domain>` when the LocalAPI is not shared); must be a DNS domain |
| `TESSERACT_LOG_LEVEL` | `info` | `debug|info|warn|error` |
| `TESSERACT_CORS_ORIGINS` | `*` | comma list; auth is header/ticket based, never cookies |
| `SHELL` | `bash` | login shell for `shell` terminals (`$SHELL -l`) |
| `TESSERACT_STT_ENGINE` | `whisper.cpp` | speech-to-text for `POST /v1/transcriptions`: `whisper.cpp` (local only, never calls a paid API) \| `auto` \| `openai-compatible` \| `none`. `auto` = whisper.cpp when its binary, ffmpeg and a model file exist, else openai-compatible when `TESSERACT_STT_URL` and `TESSERACT_STT_API_KEY` are set, else 503 naming these variables. Checked per request |
| `TESSERACT_STT_PROFILE` | `eco` | initial resource profile (`off` \| `eco` \| `balanced` \| `performance`, see `GET /v1/stt`); a profile chosen with `PUT /v1/stt` is stored in the database and wins |
| `TESSERACT_WHISPER_BIN` | `whisper-cli` (image: `/opt/whisper/bin/whisper-cli`; host workspace: `$XDG_DATA_HOME/tesseract/whisper/bin/whisper-cli` when it exists) | whisper.cpp CLI |
| `TESSERACT_WHISPER_MODELS_DIR` | `/opt/whisper/models` (host workspace: `$XDG_DATA_HOME/tesseract/whisper/models`, default `~/.local/share/…`) | absolute dir the profiles load `ggml-<model>.bin` from |
| `TESSERACT_WHISPER_MODEL` | — (image: `/opt/whisper/models/ggml-model.bin`; host workspace: `ggml-model.bin` in `TESSERACT_WHISPER_MODELS_DIR`) | absolute path of the fallback ggml model, used when the profile's model is missing from `TESSERACT_WHISPER_MODELS_DIR` |
| `TESSERACT_FFMPEG_BIN` | `ffmpeg` | converts audio to 16 kHz mono WAV for whisper.cpp |
| `TESSERACT_STT_URL` | — | OpenAI-compatible base URL (`http(s)`, no credentials/query), e.g. `https://api.openai.com/v1`, `https://api.groq.com/openai/v1`; the controller posts to `<url>/audio/transcriptions` |
| `TESSERACT_STT_API_KEY` | — | bearer key for `TESSERACT_STT_URL`; never logged, never passed to children (optional with `TESSERACT_STT_ENGINE=openai-compatible`, e.g. a local server) |
| `TESSERACT_STT_MODEL` | `whisper-1` | model field of the OpenAI-compatible request (e.g. `whisper-large-v3-turbo` on Groq) |
| `TESSERACT_GEMINI_STT_MODEL` | `gemini-3.5-flash-lite` | Default Gemini model for `provider: "gemini"`; override it without a rebuild with `PUT /v1/stt { geminiModel }` (apps Settings, `tesseract --gemini-model=NAME`), `null` resets. HTTP 404 from Gemini is reported as an unavailable model pointing at that setting. The key is not an env var: it is saved from the mobile or desktop app or `tesseract --gemini-key=KEY` (`PUT /v1/stt { geminiApiKey }`); no key = those fall back to the native engine |
| `TESSERACT_PUSH_URL` | `https://exp.host/--/api/v2/push/send` | Expo push API used for inbox pushes (`http(s)`, no credentials/query); `off` disables pushes |
| `TESSERACT_EXPO_ACCESS_TOKEN` | — | optional Expo access token, sent as `Authorization: Bearer` when Expo's enhanced push security is on |
| `TESSERACT_APNS_KEY_FILE` | — | absolute path of the APNs auth key (`AuthKey_<KEYID>.p8`) used for Live Activity (Dynamic Island) pushes; with `TESSERACT_APNS_KEY_ID` and `TESSERACT_APNS_TEAM_ID` it enables them, setting only some of the three stops startup, none = tokens are stored but nothing is sent ([runbook](../runbooks/live-activities.md)) |
| `TESSERACT_APNS_KEY_ID` | — | id of that key (1-64 letters/digits) |
| `TESSERACT_APNS_TEAM_ID` | — | Apple developer team id (1-64 letters/digits) |
| `TESSERACT_APNS_BUNDLE_ID` | `com.kevinroan.tesseract` | bundle id of the app; the `apns-topic` is `<bundle id>.push-type.liveactivity`. The development build (`APP_VARIANT=development`, see [getting started](../runbooks/getting-started.md)) is `com.kevinroan.tesseract.dev` |
| `TESSERACT_ADB_TUNNEL_PORT` | `15555` | sandbox loopback port tunnelled to the host emulator's adbd over the Android link |
| `TESSERACT_EMULATOR_ALLOW_UNISOLATED` | on | `*-android` runs may use a host emulator that is not network isolated (macOS hosts); `0`/`off` refuses it ([app-runs-and-emulator.md](app-runs-and-emulator.md) §2.3) |
| `TESSERACT_ADB` | `adb` | adb client used for `adb connect`/`disconnect` of the tunnel |
| `TESSERACT_FLUTTER` | `flutter` | Flutter SDK entry point of the `flutter-*` and Flutter `test` run targets; they are unavailable when it is not found |
| `TESSERACT_APNS_ENV` | `production` | `production` (`api.push.apple.com`) or `sandbox` (`api.sandbox.push.apple.com`, development builds) |
| `TESSERACT_ACCOUNT_ID` | — | owner Tesseract account id; with trusted keys it enables `POST /v1/auth/claim` ([ADR 0016](../adr/0016-zero-setup-tesseract-network.md)); without it the route answers 404 `claim_disabled`. Also read by the host shell and host workspace daemons |
| `TESSERACT_ACCOUNT_URL` | — | account service URL, the expected `iss` of claim assertions (trailing slashes ignored). When `TESSERACT_ACCOUNT_KEYS` is unset, keys are fetched from `<url>/v1/keys` at startup and on an unknown `kid` (at most once per 5 min) |
| `TESSERACT_ACCOUNT_KEYS` | — | pinned `AccountKeys` JSON (`{ keys: [{ kid, alg: "EdDSA", publicKey }] }`) trusted for claim assertions |
| `TESSERACT_TAILNET_HOSTNAME` | — | this daemon's Tesseract Network hostname, the expected `aud` of claim assertions (case-insensitive). Set by the desktop app on the host shell / host workspace. The controller reads `TESSERACT_TAILNET_HOSTNAME`, then `TESSERACT_HOSTNAME`, then (sandbox only) `TESSERACT_SANDBOX_ID`; with none, claims answer `claim_disabled`. Must equal the Headscale node's given name |
| `TESSERACT_TAILNET_WHOIS_SOCKET` | — | unix socket of the desktop's embedded node (`tesseract-tailnet up --whois-socket`), serving tailscaled-compatible `GET /localapi/v0/status` and `GET /localapi/v0/whois?addr=` (loopback addresses of its `--serve` proxies resolve to the tailnet caller). Set by the desktop app on the host shell / host workspace; the identity source for tailnet auto-pairing there ([ADR 0017](../adr/0017-sign-in-with-tailscale.md)). Without it the host daemons use the system tailscaled LocalAPI (`TESSERACT_TAILSCALE_SOCKET`, default its Linux socket; on macOS and Windows, with neither variable set, the system `tailscale status --json` / `whois --json` CLI), the sandbox its `--tailscale-api` sidecar socket |
| `TESSERACT_TAILNET_AUTOPAIR` | on when an identity source exists | `0` disables tailnet auto-pairing (`POST /v1/auth/claim` without an assertion) |

Invalid values stop startup with a clear message. The controller must run on a
developer laptop too (for tests): every sandbox dependency (X display, VNC,
claude, wine, java) is optional and reported as unavailable instead of crashing.

Children (processes, build steps, terminals, agent runs, git/zip helpers) get the
controller's environment **without** `TESSERACT_TOKEN`, `TESSERACT_VNC_PASSWORD`, and `TESSERACT_STT_API_KEY`, plus
`TESSERACT_PROCESS_ID` / `TESSERACT_BUILD_ID` / `TESSERACT_TERMINAL_ID` / `TESSERACT_AGENT_RUN_ID` (plus `TESSERACT_ISSUE_ID` for runs of an issue).
Agent runs also drop `CLAUDECODE`. By default children use the host's Claude Max login in `/home/dev/.claude` (the host's
`~/.claude`, bind-mounted). The one credential the controller stores is the optional long-lived token of the
`claude-token` account (`PUT /v1/claude/token`, `<dataDir>/claude-oauth-token`, 0600): runs and terminals on that
account keep the primary's dir (settings, CLAUDE.md, sessions; no `CLAUDE_CONFIG_DIR` added) and get
`CLAUDE_CODE_OAUTH_TOKEN=<token>` in place of the env credentials below. Agent runs and `claude`
terminals on another account (§5.2 `/v1/claude/accounts`) get `CLAUDE_CONFIG_DIR=/home/dev/.claude-<n>`
without `CLAUDE_CODE_OAUTH_TOKEN`/`ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN` (those are the primary's and would
override the dir's login); the account is the project's, else the default. A resumed session runs on the account whose
dir holds its newest transcript (`projects/<cwd>/<sessionId>.jsonl`; the chosen account on a tie), so a chat only follows
an account switch once the user copies it there (`POST /v1/sessions/:id/copy`).

### 4.2 Stack and operator (`infra/compose/.env`, `infra/scripts/sandbox`)

Compose interpolates these; a container receives only the variables its compose file
lists. Exported shell variables win over the env file; empty counts as unset.

| Var | Default | Meaning |
|---|---|---|
| `TESSERACT_MODE` | `tailscale` | `tailscale` \| `tesseract-net` \| `host-tailscale` \| `local` (§9); `--mode` wins |
| `TESSERACT_LOGIN_SERVER` | — | Headscale URL the sidecar logs in to (`DeviceKey.loginServer`); required in tesseract-net mode |
| `TESSERACT_NET_DOMAIN` | `tesseract.internal` | MagicDNS base domain of the Tesseract Network; builds `TESSERACT_PUBLIC_URL` in tesseract-net mode and is passed to the sandbox |
| `TESSERACT_DIND` | — | `1` adds `compose.dind.yml` (same as `--dind`) |
| `TESSERACT_TAILSCALE_LOCALAPI` | — | `1` shares the tailscaled LocalAPI socket with the sandbox (same as `--tailscale-api`, §9) |
| `TESSERACT_TAILSCALE_HOST_SOCKET_DIR` | `/var/run/tailscale` | host directory holding `tailscaled.sock` (host-tailscale/local with `--tailscale-api`); `up` refuses when the socket is missing |
| `TESSERACT_COMPOSE_PROJECT` | `tesseract` | compose project name (`[a-z0-9][a-z0-9_-]*`) |
| `TESSERACT_VOLUME_PREFIX` | `$TESSERACT_COMPOSE_PROJECT` | prefix of every named volume |
| `TESSERACT_IMAGE` | `tesseract/sandbox:latest` | image the stack runs and `sandbox build` tags |
| `TESSERACT_HOSTNAME` | `tesseract-sandbox` | tailnet node name, `TESSERACT_SANDBOX_ID` |
| `TESSERACT_SKIP_LEGACY_MIGRATION` | — | `1`: skip the Docker steps of the pre-rename migration (§3; also read by the desktop app and `tesseract server install`) |
| `TS_AUTHKEY` | — | first login of the sidecar only (`TS_AUTH_ONCE=true`); optional in tailscale mode (without it the sidecar waits for a browser login, ADR 0017); in tesseract-net mode a `sandbox` device key from the account service |
| `TS_TAILNET_DOMAIN` | — | e.g. `tail1234.ts.net`; builds `TESSERACT_PUBLIC_URL` in tailscale mode (unset while empty; the desktop app learns it after the first login) |
| `TS_EXTRA_ARGS` | — | extra `tailscale up` flags |
| `TESSERACT_BIND_ADDR` | host-tailscale: `tailscale ip -4`; local: `127.0.0.1` | IPv4 the ports are published on; wildcards and non-IPv4 values are refused |
| `TESSERACT_CONTROLLER_HOST_PORT` / `TESSERACT_VNC_HOST_PORT` | `7700` / `5901` | host side of the published ports; `TESSERACT_PUBLIC_URL` follows |
| `TESSERACT_TOKEN`, `TESSERACT_VNC_PASSWORD`, `TESSERACT_LOG_LEVEL`, `TESSERACT_CLAUDE_PERMISSION_MODE`, `TESSERACT_CORS_ORIGINS` | as §4.1 | passed to the sandbox |
| `TESSERACT_STT_ENGINE`, `TESSERACT_STT_PROFILE`, `TESSERACT_STT_URL`, `TESSERACT_STT_API_KEY`, `TESSERACT_STT_MODEL`, `TESSERACT_WHISPER_MODELS_DIR`, `TESSERACT_WHISPER_MODEL`, `TESSERACT_GEMINI_STT_MODEL` | as §4.1 | passed to the sandbox; the entrypoint moves `TESSERACT_STT_API_KEY` into `/run/tesseract/controller.env` like `TESSERACT_TOKEN` |
| `TESSERACT_DISPLAY_GEOMETRY` | `1600x900` | Xvnc geometry |
| `TESSERACT_HOST_CLAUDE_DIR` | `$HOME/.claude` | host dir bind-mounted at `/home/dev/.claude`: the host's Claude Max login is the sandbox's only Claude credential (`ANTHROPIC_API_KEY`/`CLAUDE_CODE_OAUTH_TOKEN` are not passed through) |
| `TESSERACT_HOST_CLAUDE_ACCOUNTS` | `auto` | extra host Claude accounts (`work personal`, or `name=/abs/path`; empty or `auto`: every signed-in `~/.claude-<n>`, same test as `TESSERACT_CLAUDE_ACCOUNTS`, found again on each stack command and direct access start): `infra/scripts/sandbox` writes a compose override (`${XDG_STATE_HOME:-~/.local/state}/tesseract/compose.<project>.claude-accounts.yml`, added to every compose call) binding each existing `~/.claude-<n>` at `/home/dev/.claude-<n>` and passing `TESSERACT_CLAUDE_ACCOUNTS`; missing dirs are skipped with a warning, never created |
| `TESSERACT_HOST_ANDROID_SDK` | — | absolute path of a Linux x86_64 host Android SDK: adds `compose.host-android-sdk.yml`, bind-mounting it read-only at `/opt/android-sdk` over the image's. `up` refuses on a non-Linux/x86_64 host or a dir without `platform-tools/` and `platforms/` |
| `TESSERACT_HOST_GRADLE_CACHE` | — | absolute path of the host Gradle user home's `caches/` (holds `modules-2/`): adds `compose.host-gradle-cache.yml`, bind-mounting it read-only at `/opt/gradle-ro-cache` with `GRADLE_RO_DEP_CACHE` set. `up` refuses without `modules-2/` |
| `SANDBOX_CPUS` / `SANDBOX_MEMORY` / `SANDBOX_PIDS` | `4` / `8g` / `4096` | sandbox limits |
| `DIND_CPUS` / `DIND_MEMORY` / `DIND_PIDS` | `4` / `8g` / `4096` | dind limits (cap everything it runs) |
| `TZ` | `UTC` | sandbox time zone |
| `DEV_UID`, `DEV_GID`, `WITH_ANDROID`, `WITH_MONO`, `CLAUDE_CODE_VERSION`, `WITH_WHISPER`, `WHISPER_MODELS` | §8 | build args passed by compose (compose defaults `WITH_WHISPER=true`, `WHISPER_MODELS="base small"`) |

Image-provided environment: `TESSERACT_IMAGE_VERSION`, `TESSERACT_WORKSPACE`,
`TESSERACT_HOST`, `TESSERACT_PORT`, `TESSERACT_DATA_DIR`, `TESSERACT_VNC_HOST`, `TESSERACT_DISPLAY`,
`TESSERACT_DISPLAY_GEOMETRY`, `TESSERACT_VNC_PORT`, `XDG_RUNTIME_DIR=/run/user/<uid>`,
`WINEPREFIX`/`WINEARCH`/`WINEDEBUG`, `APPIMAGE_EXTRACT_AND_RUN=1`, `DISABLE_AUTOUPDATER=1`,
`JAVA_HOME`, `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `TESSERACT_WHISPER_BIN`, `TESSERACT_WHISPER_MODELS_DIR`, `TESSERACT_WHISPER_MODEL`. `DISPLAY` is not set globally: only
interactive login shells get `DISPLAY=:1` (`/etc/profile.d/tesseract.sh`). Rootfs helper
knob: `TESSERACT_WAIT_X_TIMEOUT` (s, default 60).

### 4.3 Host shell daemon (`tesseract-controller host …`, runs on the host)

| Var | Default | Meaning |
|---|---|---|
| `TESSERACT_HOST_SHELL_BIND` | first line of `tailscale ip -4` (`tailscale` from `PATH`, else on macOS `/Applications/Tailscale.app/Contents/MacOS/Tailscale`) | IPv4 to listen on; `--bind` wins. Wildcards, empty values and anything but loopback or `100.64.0.0/10` stop startup |
| `TESSERACT_HOST_SHELL_PORT` | `7701` | port; `--port` wins |
| `TESSERACT_HOST_SHELL_DIR` | `$XDG_CONFIG_HOME/tesseract/host-shell` (`~/.config/tesseract/host-shell`) | state directory (`state.json`) |
| `TESSERACT_HOST_SHELL_PUBLIC_URL` | the `tailscale serve` HTTPS URL proxying to `http://<bind>:<port>` at `/` (`tailscale serve status --json`), else `http://<bind>:<port>` | URL put into the `host pair` link. iOS blocks plain http to the Tailscale IP, so serve it over HTTPS: `tailscale serve --bg --https=8443 http://<bind>:7701` |
| `TESSERACT_COMPOSE_PROJECT` | unset: every compose project | the sandbox network watchdog only checks this project ([networking](networking-tailscale.md#default-mode-userspace-sidecar)) |
| `SHELL` | `bash` | host terminals run `$SHELL -l` in `$HOME` |
| `TESSERACT_ANDROID_SDK_ROOT` | `$HOME/.local/share/tesseract/android-sdk` if it has `emulator/emulator`, else `$ANDROID_SDK_ROOT`, else `$ANDROID_HOME` | SDK with `emulator/` and `system-images/` |
| `TESSERACT_ADB` | `adb` | host adb client (the user's adb server on 5037) |
| `TESSERACT_SCRCPY_SERVER` | `/usr/share/scrcpy/scrcpy-server`, else `/usr/local/share/scrcpy/scrcpy-server`, else (Homebrew on Apple silicon) `/opt/homebrew/share/scrcpy/scrcpy-server` | scrcpy server jar |
| `TESSERACT_SCRCPY_VERSION` | parsed from `scrcpy --version` | must equal the jar's version |
| `TESSERACT_FFMPEG` | `ffmpeg` | H.264 → MJPEG for `/v1/android/screen` viewers that can't decode H.264 (or with `encoding: "mjpeg"`), and for `/v1/ios/screen`: tesseract-simcap's H.264 → JPEG for mjpeg sessions (without ffmpeg those fall back to idb), idb's H.264 → JPEG in the idb fallback (idb's own MJPEG without it) |
| `TESSERACT_EMULATOR_PORT` | `5554` | emulator console port; adbd = +1; serial `emulator-<port>` when not isolated |
| `TESSERACT_EMULATOR_GPU` | macOS: `host`; Linux: `swiftshader_indirect` | emulator `-gpu` |
| `TESSERACT_EMULATOR_ISOLATION` | Linux: `netns`; macOS: `none` (no user/network namespaces) | `netns`: emulator in its own user + network namespace, guest egress only to public addresses through a filtering proxy, adb via a host bridge (serial `127.0.0.1:<port>`); needs `unshare`, `ip` and unprivileged user namespaces, else `GET /v1/android` is `available: false`. `none`: emulator on the host network (the guest, and the linked sandbox, can reach host loopback, LAN, tailnet) |
| `TESSERACT_EMULATOR_ALLOW_NETS` | — | comma-separated CIDRs the isolated guest may still reach (e.g. a LAN backend) |
| `TESSERACT_EMULATOR_ADB_PORT` | free port, kept across daemon restarts | host loopback port of the adb bridge to the isolated emulator |
| `TESSERACT_IOS` | `off` | `on`/`1`: iOS Simulator support (macOS only; [ios-simulator-macos.md](ios-simulator-macos.md)). Off: `GET /v1/ios` is `available: false`, `reasonCode: "disabled"`, and the iOS link is not dialled |
| `TESSERACT_XCRUN` | `/usr/bin/xcrun` | `xcrun` used for `simctl` and `xcodebuild -version` |
| `TESSERACT_IDB` | `idb` on `PATH` + Homebrew + `~/Library/Python/*/bin`, `~/.local/bin` | idb CLI (`pip3 install fb-idb`) |
| `TESSERACT_IDB_COMPANION` | `idb_companion` on the same path | `brew install facebook/fb/idb-companion` |
| `TESSERACT_SIMCAP` | `tesseract-simcap` next to the compiled daemon (`~/.tesseract/bin`, `Tesseract.app/Contents/Resources/bin`), else on the tool path + `~/.tesseract/bin`; macOS only | iOS screen helper (§5.7, [ios-simulator-macos.md](ios-simulator-macos.md) §2.3): reads the Simulator framebuffer and encodes clean H.264. Without it, when its `probe` fails or when it exits before its first key frame, `/v1/ios/screen` falls back to idb (JPEG) and logs a warning once. idb is still needed for input and the screen geometry |
| `TESSERACT_ANDROID_SHARE_EMULATORS` | `off` | `on`: also tunnel every other online `emulator-<port>` the host adb lists (Android Studio, `emulator -avd …`) to the linked sandbox. They run on the host network, so **the sandbox can reach host loopback (incl. the host adb server), LAN and tailnet through them** |

Host terminals get the daemon's environment without `TESSERACT_HOST_SHELL_*`, plus
`TERM=xterm-256color`, `COLORTERM=truecolor`, `LANG`.

The desktop app (Preferences → Host Shell, and the "This Computer" tab of Pair a Device) drives the same
CLI: it runs `host serve` as its child process (stopped on quit; `setpriv --pdeathsig` when available),
rotates with `host token --rotate` and reads `host pair --json`.
It runs `bun apps/controller/src/index.ts` from its checkout, or `TESSERACT_CONTROLLER_COMMAND`;
"Start With Tesseract" is `host_shell_autostart` in the desktop `config.json`. The Electron app
(`apps/electron`, §12) resolves the command in this order: `TESSERACT_CONTROLLER_COMMAND`, the bundled
`resources/bin/tesseract-controller` in a packaged build, `bun apps/controller/src/index.ts` in a checkout,
then `apps/controller/dist/tesseract-controller`. It fills `TESSERACT_ANDROID_SDK_ROOT` (and `TESSERACT_ADB`) from the
SDK its setup wizard installed when they are not already set, and on macOS `TESSERACT_SIMCAP` when unset and the file
exists (packaged: `resources/bin/tesseract-simcap`; checkout: `apps/electron/dist-cli/mac-<arch>/tesseract-simcap`); after an iOS
setting change the daemon restarts only when `TESSERACT_IOS` or `TESSERACT_SIMCAP` changed.

Pair a Device also has a **Master host** tab: the host shell of the machine that runs the *active* sandbox
when that sandbox is remote (e.g. a Mac reached over the tailnet; not shown as linkable when the connection is
`docker`-discovered or its URL is loopback, where "This Computer" already is that host). Its token is not
discoverable, so the user pastes that machine's `tesseract://host?…` link (`tesseract server pair` there) once;
the app validates it, stores it in `config.json` `masterHosts` keyed by the sandbox URL (§12.4) and shows it
online when `GET <url>/v1/health` answers as the host shell (IPC service `masterHost`: `state`, `link`, `unlink`).

A project's detail page groups its actions into **Sandbox** (Ask Claude, Claude terminal, Shell,
Display, Claude account) and **This computer** (**Claude**, **Host shell** and **Git**) for the
project's host copy (the `hostPath` of its sync-back link; without one the group shows a muted
"Not linked" hint). Git opens a small popover with a
commit message field, **Commit all**, **Pull** and **Push**. Claude and Host shell need the daemon
running, then
`POST /v1/terminals` with `cwd: hostPath` and `kind: "claude"` or `"shell"` (IPC
`hostShell.openTerminal({ projectId, title, kind })`) and open the daemon's `/ui/terminal` page in
its own window. Claude runs the user's own `claude` CLI and login on the host, not the sandbox's.
When the project has no host copy on this computer and the active sandbox has a linked master host, the group is
named after that machine and offers **Claude** and **Shell** there (no Git): the user sets the project's absolute
folder on that machine once (IPC `masterHost.folder` / `setFolder`, stored under `folders` in the `masterHosts`
entry), and `hostShell.openTerminal({ …, host: "master" })` opens the terminal
through the linked host shell.
Commit runs `git add --all` then `git commit -m <message>`; Pull and Push run `git pull --ff-only` /
`git push`. All run in `hostPath` from the main process
(`GIT_TERMINAL_PROMPT=0`, 5 min timeout); they act on this computer's own repo like sync-back.

### 4.4 Desktop app and `tesseract` CLI (`apps/electron`, runs on the host)

| Var | Default | Meaning |
|---|---|---|
| `TESSERACT_DESKTOP_CONFIG` | see §12.4 | path of `config.json` (app and CLI) |
| `TESSERACT_USER_DATA` | OS user-data dir (§12.4) | Electron `userData`: sandbox env file, downloads, Android catalog cache, window state |
| `TESSERACT_STATE_DIR` | `$XDG_STATE_HOME/tesseract`, else `~/.local/state/tesseract` (Windows `%LOCALAPPDATA%\Tesseract\state`) | sync-back links and snapshots (shared with the GTK app) |
| `TESSERACT_DESKTOP_URL` / `TESSERACT_TOKEN` / `TESSERACT_DESKTOP_NAME` / `TESSERACT_DESKTOP_PAIRING_URL` | — | connection used when `config.json` has none (url + token both required) |
| `TESSERACT_DESKTOP_LOG` | `info` | main-process log level `debug\|info\|warn\|error` (`--debug` = `debug`) |
| `TESSERACT_FEATURES` | — (the `features` key of `config.json`) | comma list of optional features to turn on, app and CLI (§12): `sandbox` (Docker, VM, sandbox, containers, domains, display, Android, sync-back, master host) or `all`; the e2e and snapshot runs set `sandbox` unless it is already set |
| `TESSERACT_FIXTURES` | — | `1` = renderer runs on fixtures (no controller, no Docker); set by snapshots and e2e |
| `TESSERACT_SNAPSHOT` | — | `1` = isolated run: no single-instance lock (snapshots, e2e) |
| `TESSERACT_CONTROLLER_COMMAND` | — | command line for the host shell daemon (§4.3) |
| `TESSERACT_SANDBOX_IMAGE_REF` | — | registry ref the wizard may **pull** instead of building (`sandboxImageRef` in `config.json` wins) |
| `TESSERACT_DISABLE_UPDATES` | — | set = no background update checks |
| `TESSERACT_DISABLE_DISCOVERY` | — | `1` = no Docker discovery of a running sandbox on first run (§12.2); set by the tests |
| `TESSERACT_ANDROID_REPOSITORY_URL` / `TESSERACT_ANDROID_SYSIMG_URL` | Google's `…/repository/repository2-3.xml` / `…/sys-img/google_apis/sys-img2-3.xml` | Android catalog mirror (app and CLI): a full `.xml` URL, or a base URL the default file name is appended to; `http`/`https` only, else `invalid_argument` |
| `TESSERACT_APP_PATH` | installed app (AppImage copy: `appPath` in `~/.local/share/tesseract/app.json`, §12.5) | CLI: the app executable `tesseract open` launches |
| `TESSERACT_SANDBOX_CONTEXT` | bundled `resources/sandbox`, else (AppImage copy) `sandboxDir` in `~/.local/share/tesseract/app.json`, else the checkout | CLI: directory holding `infra/compose` and the Dockerfile |
| `TESSERACT_SERVER_TS_AUTHKEY` | saved key | Tailscale auth key new server containers join with (overrides `config.json`) |
| `TESSERACT_CLOUDFLARE_TOKEN` | saved token | Cloudflare API token for public URLs (overrides `config.json`) |
| `ELECTRON_RENDERER_URL` | — | set by `electron-vite dev` to `http://127.0.0.1:4545` |
| `TESSERACT_COMPOSE_PROJECT`, `TESSERACT_CONTROLLER_HOST_PORT`, `TESSERACT_BIND_ADDR` | §4.2 | read by sandbox discovery (find a running `tesseract` stack and its controller port) |
| `XDG_CONFIG_HOME`, `XDG_STATE_HOME`, `XDG_CACHE_HOME` | — | move config, state and cache dirs as usual (also on macOS/Windows when set) |
| `ANDROID_AVD_HOME`, `ANDROID_USER_HOME` | `~/.android/avd` | where AVDs are written and listed |

Build-time only (`scripts/dist.ts`): `TESSERACT_UPDATE_URL`, `TESSERACT_UPDATE_CHANNEL` (update feed),
`TESSERACT_NOTARIZE` + `APPLE_API_KEY`/`APPLE_API_KEY_ID`/`APPLE_API_ISSUER`, or `APPLE_ID`/`APPLE_APP_SPECIFIC_PASSWORD`/`APPLE_TEAM_ID`,
or `APPLE_KEYCHAIN_PROFILE` [`APPLE_KEYCHAIN`] (macOS notarization), `TESSERACT_ACCOUNT_URL` / `--account-url` (account service URL
stamped into the build; the runtime `TESSERACT_ACCOUNT_URL` and the Preferences override win). E2E only: §11.

## 5. Controller protocol v1

`PROTOCOL_VERSION = 1`. JSON over HTTPS; all REST paths are under `/v1`.

### 5.1 Auth and errors

* REST: `Authorization: Bearer <token>`; constant-time compare. Only
  `GET /v1/health` and `POST /v1/auth/claim` are public. The token is the main token or a **device token** issued by
  a claim ([ADR 0016](../adr/0016-zero-setup-tesseract-network.md)): random 32 bytes base64url, stored as SHA-256 in
  `device_tokens` (`id, hash, accountId, name, service, createdAt, lastUsedAt`), compared on hashes in constant time,
  `lastUsedAt` updated at most once a minute. Device tokens can mint tickets; `/v1/auth/devices*` needs the main token. 401 responses carry `WWW-Authenticate: Bearer realm="tesseract"`.
* WebSocket and browser-opened URLs (WebView pages, artifact, build output, project file and received file downloads, upload content) use a
  **one-time ticket**: `POST /v1/auth/ticket` → `200 { ticket, expiresAt }`
  (random 32 bytes, valid 60 s, consumed on first use, not scoped to a target).
  WS URLs take `?ticket=`; a ticket is never accepted as a bearer token.
* Browser pages under `/ui/*` are static and secret-free; they read
  `ticket`/`password`/`session`/`viewOnly`/`input` from the **URL fragment** (`#…`, never sent
  to the server), clear it, and then open the WS with `?ticket=`.
* Errors: HTTP status + `{ "error": { "code": string, "message": string } }`.
  Codes → status: `bad_request` 400, `unauthorized` 401, `forbidden` 403,
  `not_found` 404, `conflict` 409, `internal` 500, `unavailable` 503; claim codes: `claim_disabled` 404,
  `invalid_assertion` 401, `assertion_replayed` 401, `wrong_audience` 403, `wrong_account` 403, `rate_limited` 429,
  `not_configured` 503 (`ERROR_CODES` / `ERROR_STATUS`). Exceptions:
  bodies over 1 MiB (8 MiB for `POST /v1/claude/import`, 28 MiB for `POST /v1/uploads`, 1 GiB for `POST /v1/projects/:id/sync` and `POST /v1/sync/requests/:id/apply`, 64 MiB for `POST /v1/sync/requests/:id/plan`) get **413** with code `bad_request`; a plain GET (no upgrade) on a
  WS-only path gets 400.

### 5.2 REST endpoints

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/v1/health` | — | `Health { ok, version, protocolVersion, sandboxId, runtime, service?, name?, localSandbox? }`: `service` is `sandbox` or `host-workspace`, `name` the machine's display name, so the phone recognises Tesseract machines among tailnet peers; on the `host` runtime `localSandbox` is the `sandboxId` of the sandbox stack on the same computer (`TESSERACT_HOSTNAME` of its env file, default `tesseract-sandbox`; absent without one), so clients show the host and that sandbox as one computer and switch each project between them (`describeServiceHealth` in `@tesseract/protocol` also reads older bodies) |
| POST | `/v1/auth/ticket` | — | `200 Ticket { ticket, expiresAt }` |
| POST | `/v1/auth/claim` | `ClaimRequest { assertion }`, or an empty body / `TailnetClaimRequest { mode: "tailnet" }` (`parseClaimRequest`); no bearer; 10/min per remote address | **Tailnet mode ([ADR 0017](../adr/0017-sign-in-with-tailscale.md)):** the controller whois-es the caller through its identity source; it issues a device token (`name` = caller node hostName, `accountId` = `tailnet:<caller loginName>`, so it never collides with account-service ids; a re-claim replaces the same device's token) only when the caller's user loginName equals the controller's own tailnet owner (LocalAPI status `Self` user), the caller node is untagged and is not the controller's own node; else 403 `wrong_account`; 404 `claim_disabled` without an identity source or with `TESSERACT_TAILNET_AUTOPAIR=0`. **Assertion mode:** `200 ClaimResponse { token, deviceId, name }`: verifies the assertion (`verifyClaimAssertion` in `@tesseract/protocol`: signature by a trusted `kid`, `exp` in the future with 30 s skew, `exp - iat` ≤ 300, `iss` = `TESSERACT_ACCOUNT_URL`, `sub` = `TESSERACT_ACCOUNT_ID`, `aud` = own tailnet hostname case-insensitive, `svc` = this daemon's role), rejects a seen `jti` (`assertion_replayed`, kept until expiry), then issues a new device token replacing one with the same `accountId` + `name` (`cnm`) + `service`. 404 `claim_disabled` when unconfigured; 401 `invalid_assertion`; 403 `wrong_account` / `wrong_audience`; 429 `rate_limited` |
| GET | `/v1/auth/devices` | main token only | `ControllerDeviceList { devices: ControllerDevice { id, name, accountId, service, createdAt, lastUsedAt }[] }` |
| DELETE | `/v1/auth/devices/:id` | main token only | `204`; revokes that device token |
| GET | `/v1/status` | — | `SandboxStatus` |
| GET | `/v1/identity` | — | `Identity`: Tailscale viewer, owner, node and tailnet (§5.4); never fails because Tailscale is unreachable, it reports `available: false` and nulls |
| GET | `/v1/claude/accounts` | — | `ClaudeAccountList { defaultAccountId, accounts: ClaudeAccountProfile[] }`: primary first, then `TESSERACT_CLAUDE_ACCOUNTS` order, then `claude-token` (`kind: "token"`, always `present`/`loggedIn`, `configDir` = the primary's) when a token is stored; the others are `kind: "config_dir"` (clients default a missing `kind` to it); login, account, plan and expiry per dir; never contains a secret |
| GET | `/v1/opencode/models` | — | `OpencodeModelList { available, models, efforts }`: `available` is false when opencode is not installed; `models` are the `provider/model` lines of `opencode models`, `efforts` maps a `provider/model` to its effort levels (its variants in `opencode api GET /api/model`; models without any, or an opencode without `api`, have none) (cached 60 s), for the composers' model and effort pickers when opencode is the agent |
| GET | `/v1/claude/commands?projectId=` | — | `ClaudeCommand[]` sorted by name: slash commands Claude Code accepts in the sandbox, for the composers' `/` hints. Built-ins (`CLAUDE_BUILTIN_COMMANDS`), managed skills (`/etc/claude-code/.claude/skills/<n>/SKILL.md`), the selected account's `skills/<n>/SKILL.md` and `commands/**/*.md` (`commands/git/commit.md` → `git:commit`), then the project's `.claude/skills` and `.claude/commands`; same name: project > user > managed > builtin. Frontmatter `name`/`description` (else dir/file name and first body line); `user-invocable: false` skills and names off `CLAUDE_COMMAND_NAME_PATTERN` are skipped; symlinks leaving the root are ignored; cached 10 s. 404 unknown project. The desktop follow-up composer adds `/clear` itself (never sent to Claude): it starts a new chat in the same project and can delete every turn of the current one, stopping a running turn first |
| PUT | `/v1/claude/accounts/default` | `SetDefaultClaudeAccount { accountId }` | `200 ClaudeAccountList`; 404 unknown, 400 not mounted. Used by runs and terminals whose project has no account of its own |
| PUT | `/v1/claude/token` | `SetClaudeToken { token }` (`claude setup-token`, trimmed, `CLAUDE_OAUTH_TOKEN_PATTERN`) | `200 ClaudeAccountList` with the `claude-token` account; replaces a stored token; 400 malformed. Not added when `TESSERACT_CLAUDE_ACCOUNTS` already has a `token` name. Set from the desktop app's Preferences → Claude |
| DELETE | `/v1/claude/token` | — | `200 ClaudeAccountList` without `claude-token`; a default of `claude-token` falls back to the primary; projects pinned to it fail like any removed account (503) until they pick another |
| GET | `/v1/claude/auth` | — | `ClaudeAuthStatus` (§5.4): which credential the sandbox's Claude Code uses (`method` = first of `oauth_token`, `credentials`, `api_key`, else `none`), account from the global config's `oauthAccount`, subscription and expiry from `.credentials.json`; never contains a secret |
| POST | `/v1/claude/import` | `ClaudeImport { credentials?, account?, files? }` (body limit 8 MiB) | `200 ClaudeImportResult { status, written, skipped }`: `credentials` replaces `claudeAiOauth` in `.credentials.json` (other keys kept); `account` merges only `CLAUDE_IMPORT_ACCOUNT_KEYS` into the global config (`projects` etc. kept); `files` must be normalized relative paths matching `CLAUDE_IMPORT_PATHS` that stay in `$CLAUDE_CONFIG_DIR` without symlinks leading out; `settings.json` must be a JSON object and loses `CLAUDE_IMPORT_DROPPED_SETTINGS` (`settings.json#<key>` in `skipped`). Files are written atomically; `settings.json`, `.credentials.json` and the global config are first copied to `<file>.tesseract-bak`. `written`/`skipped` paths are relative to `$CLAUDE_CONFIG_DIR`; the global config is `.claude.json` (inside it) or `~/.claude.json`. Refused parts go to `skipped`; only schema errors are 400 |
| GET | `/v1/context` | — | `AgentContext { files: AgentContextFile[] }`: regular files `.agent/*.md` and `.agent/projects/<id>/*.md` (no symlinks, FIFOs or devices), content capped at 64 KiB each |
| GET | `/v1/projects` | — | `Project[]` |
| POST | `/v1/projects` | `CreateProject { name, gitUrl?, branch?, confidential?, path? }` (`path`: `host` runtime only, an existing absolute folder inside an allowed root, not together with `gitUrl`/`branch`) | `201 { project, processId? }` (clone runs as a tracked process); 409 if the directory exists. On `host`: `path` is linked in place (idempotent; 400 on a sandbox, 403 outside both roots, 404 missing), else `<projectsRoot>/<id>` is created or cloned and linked (409 unless missing or empty, 503 when it cannot be made; a failed clone that left nothing removes link and folder and publishes `project.deleted`); `confidential: true` marks the project confidential (§6.1, the client sends a pseudonym as `name`; when that name's id equals the `path` folder's or the `gitUrl` repository's name, the id becomes `confidential-<6 hex>` instead) |
| GET | `/v1/host/folders` | `?path=<abs>` (default: the home) | `HostFolders { path, parent: string \| null, home, root?, entries: { name, path, git, projectId: string \| null }[] }` on the `host` runtime (400 on `sandbox`): visible directories only, sorted, at most 500; two roots are allowed by realpath, the home and `projectsRoot` (its `parent` is the home; `root` names the one containing `path`); links that leave both are left out; 403 outside, 404 missing, 400 not a folder ([ADR 0015](../adr/0015-direct-access-by-default.md)) |
| GET | `/v1/projects/:id` | — | `Project` |
| PUT | `/v1/projects/:id/name` | `RenameProject { name: string \| null }` | `200 Project` and `project.updated`; sets the display name only (id and directory stay); null restores the package.json name or id; 404 unknown project |
| PUT | `/v1/projects/:id/hidden` | `SetProjectHidden { hidden: boolean }` | `200 Project` and `project.updated`; `Project.hidden` leaves it out of the desktop project lists, nothing stops; removing the project clears it; 404 unknown project |
| PUT | `/v1/projects/:id/color` | `SetProjectColor { color: string \| null }` | `200 Project` and `project.updated`; sets the project's `#rrggbb` color; null restores the automatic tint; removing the project clears it; 404 unknown project |
| PUT | `/v1/projects/:id/claude-account` | `SetProjectClaudeAccount { accountId: string \| null }` | `200 Project` and `project.updated`; null follows the default account; 404 unknown project or account, 400 for an account whose dir is not mounted |
| DELETE | `/v1/projects/:id` | `?force=1` (or `true`) | `200 DeletedProject { id, trashPath }`: on `host` only the link is removed and `trashPath` is the repository, which stays; on `sandbox` moves `/workspace/projects/<id>` to `<os tmpdir>/tesseract-deleted-projects/<id>-<ts>` (the host copy is never touched), drops the sync-back baseline and blobs (the confidential mark stays), publishes `sync.changed`, `project.deleted`; without `force`, 409 when the project has changes not synced back to the host or no baseline (never pushed from a host); 409 (even with `force`) while a process, build, terminal or agent run of the project is running or a `pending`/`claimed` sync request exists; 404 unknown project |
| POST | `/v1/projects/:id/sync` | `?confidential=1`; tar archive body, `Content-Type` `application/x-tar` or `application/gzip` (body limit 1 GiB) | `201 Project` when the directory was created, else `200 Project`: `confidential=1` (exactly `1`) first marks the project confidential (one-way; other values or none leave the mark as is); extracts with `tar --no-same-owner` over `/workspace/projects/<id>`; files missing from the archive are kept; a bad archive is 400 (a directory created for it is removed), another content type 400; publishes `project.updated`. Sent by `tesseract --sync` (desktop), which archives the cwd (in a git checkout: tracked and unignored files, plus `.git` at the top level) |
| GET | `/v1/projects/:id/git` | — | `GitDetails { branch, ahead, behind, files: GitFileStatus[], log: GitCommit[] }`; in a confidential project every `author` is `REDACTED` and each `subject` goes through `redactSecrets` (§6.1) |
| POST | `/v1/projects/:id/git` | `RunProjectGit { action: "pull" \| "push" \| "commit", message? }` (`commit` needs `message`, else 400) | `ProjectGitResult { action, output }`; `pull` is `git pull --ff-only`, `commit` is `git add --all` + `git commit -m`; runs with the user's git config, `GIT_TERMINAL_PROMPT=0`, 300 s timeout; 409 with git's output when it fails |
| GET | `/v1/projects/:id/files` | `?path=` (project-relative, default the root) | `ProjectDirectory { projectId, path, entries: ProjectFile[], truncated }`: folders first, then by name; `ProjectFile { name, path, kind: "dir" \| "file" \| "symlink" \| "other", sizeBytes (files only), modifiedAt }`; at most 2000 entries (`truncated`); 404 unless the realpath stays inside the project, 400 for a non-directory |
| GET | `/v1/projects/:id/files/search` | `?q=&limit=` (`limit` 1–100, default 20) | `ProjectFileSearch { projectId, paths }`: project-relative files matching `q`, best first (file name before folder matches, then letters in order), for the desktop composers' `@` hints; git-ignored files are left out, outside git dependency and cache folders are |
| GET | `/v1/projects/:id/files/download` | `?path=`; bearer **or** `?ticket=` | file stream (`Content-Disposition: attachment`, single `Range` → 206); 404 unless the realpath stays inside the project, 400 for a non-regular file |
| POST | `/v1/projects/:id/files/taildrop` | `SendProjectFile { path, targetId }` | `ProjectFile` once LocalAPI `file-put` accepted the file; errors as `POST /v1/artifacts/:id/taildrop` |
| GET | `/v1/projects/:id/storage` | — | `ProjectStorage { projectId, totalBytes, sourceBytes, entries: { category: "dependencies" \| "builds" \| "caches", sizeBytes, paths }[], measuredAt }`: `du -sk` of the project folder (`.git` included) and of regenerable folders found by name (`node_modules`, `.venv`, `Pods`…; `build`, `dist`, `out`, `release`, `target`…; `.gradle`, `.expo`, `.next`, `__pycache__`…; not descending into them or `.git`, depth 8). In a git work tree a folder counts only when `git check-ignore` matches it; outside git only `dependencies` and `caches` count. Cached 30 s per project |
| POST | `/v1/projects/:id/storage/clear` | `ClearProjectStorage { categories?: StorageCategory[] }` (omitted: all) | `200 ProjectStorage` re-measured after deleting the folders a fresh scan finds for those categories (source is never touched); 409 while a process, build, terminal or agent run of the project is running |
| GET | `/v1/projects/:id/sync/changes` | — | `SyncChanges`: current tree vs the baseline recorded by the last push ([sync-back.md](sync-back.md)); 404 unknown project |
| POST | `/v1/projects/:id/sync/export` | `SyncExport { paths: SyncPath[] (1–5000) }`, each a current `added`/`modified` change | `200 application/gzip` tar of those files (regular files and symlinks only); 400 for a path that is not a current change |
| POST | `/v1/projects/:id/sync/ack` | `SyncAck { changes: { path, sha256 \| null, executable? }[] }` | `200 SyncChanges`; moves the baseline entries to the acked hashes and executable bits (null removes; `executable` omitted: the sandbox file's, when its hash matches); stores the blob of each acked hash the sandbox file has; publishes `sync.changed` |
| POST | `/v1/projects/:id/sync/discard` | `SyncDiscard { paths?: SyncPath[] (1–5000) }` (omitted: every change) | `200 SyncDiscardResult { discarded, unavailable, backupPath, changes }`: puts the sandbox files back to the baseline (`added` removed, others restored from blobs with the baseline executable bit; no blob → `unavailable`, untouched), sandbox versions copied to `sync/backups/<id>/discard-<ts>/` first, all or nothing; 400 without a baseline or for a path that is not a current change or is behind a sandbox symlink; 409 while a `pending`/`claimed` request exists; 500 when it failed and was rolled back; publishes `sync.changed`, `project.updated` |
| GET | `/v1/projects/:id/sync/requests` | — | `SyncRequest[]` newest first (last 50) |
| POST | `/v1/projects/:id/sync/requests` | `CreateSyncRequest { kind: "pull" \| "revert" \| "get", paths?, force?, source? }` | `201 SyncRequest`; 409 while a `pending`/`claimed` request exists; 400 for `pull`/`get` without a baseline; publishes `sync.updated` |
| GET | `/v1/sync/requests?status=` | — | `SyncRequest[]` across projects (desktop polls `status=pending`) |
| POST | `/v1/sync/requests/:id/claim` | `ClaimSyncRequest { host }` | `200 SyncRequest` (`claimed`); 409 unless `pending`; publishes `sync.updated` |
| POST | `/v1/sync/requests/:id/complete` | `CompleteSyncRequest { status: "applied" \| "failed", result?, error? }` | `200 SyncRequest`; 409 unless `claimed`; publishes `sync.updated` |
| POST | `/v1/sync/requests/:id/cancel` | — | `200 SyncRequest` (`cancelled`); 409 unless `pending`; publishes `sync.updated` |
| POST | `/v1/sync/heartbeat` | `SyncHeartbeat { host, projects: ProjectId[], changes?: Record<ProjectId, number> }` | `204`; remembers the host per linked project for `SyncChanges.host` (online = seen in the last 60 s) and its host-side change count; publishes `sync.changed` when a count moves |
| POST | `/v1/sync/requests/:id/plan` | `SyncGetPlan { hostPath, changes: { path, kind, sha256 \| null, executable }[] (≤ 5000), git: { changed, deleted } \| null }` | `200 SyncGetPlanResponse { request, upload, gitUpload }`; 409 unless a `claimed` `get`; 400 for a duplicate path, a hash on a delete (or none on an add/modify) or a path behind a sandbox symlink; conflicts without `force` complete the request `failed` (sync-back.md §6) |
| POST | `/v1/sync/requests/:id/apply` | gzip or plain tar of exactly `upload` + `.git/<gitUpload>` (body limit 1 GiB) | `200 SyncRequest` (`applied` with the `get` stats, or `failed` on conflicts); 409 unless `claimed` with a plan; 400 for a bad archive or an unplanned hash (the request stays `claimed`); 500 when applying failed and was rolled back; publishes `sync.updated`, `sync.changed`, `project.updated` |
| GET | `/v1/deploys` | `?status=&container=` | `Deploy[]` newest first (last `LIMITS.maxDeployList` = 50); the desktop host polls `status=pending` ([server-containers.md](server-containers.md#sandbox-deploys)) |
| POST | `/v1/deploys` | `CreateDeploy { container, path, app?, port?, hostname?, create?, cpus?, memoryMb? }` | `201 Deploy` (`pending`): `path` is an absolute directory inside `/workspace` (realpath) holding `compose.yml`/`compose.yaml`/`docker-compose.yml`/`docker-compose.yaml` (`kind: "compose"`) or a `Dockerfile` (`kind: "dockerfile"`); the controller archives it itself (gzip tar without `.git` and `node_modules`, at most `LIMITS.maxDeployBundleBytes` = 512 MiB) into `$TESSERACT_DATA_DIR/deploys/<id>.tar.gz` and records `sha256`/`bytes`; `app` defaults to the directory name slugged (`DEPLOY_APP_PATTERN`), `projectId` from the path; `hostname` requires `port`; `cpus` (≤ `LIMITS.maxDeployCpus` = 64) and `memoryMb` (integer, `LIMITS.minDeployMemoryMb`–`LIMITS.maxDeployMemoryMb` = 256–262 144) require `create`. `create: true` lets the host create `tesseract-ct-<container>` when it does not exist (the host always asks its user to approve the creation, regardless of `autoDeploy`). 400 for a path outside the workspace, no compose file or Dockerfile, an oversized bundle, a reserved container name (`sandbox`, `tailscale`, `docker`, `host`, `localhost` and the CLI words `targets`, `ls`, `status`, `cancel`) that is not a current target, or, without `create`, a container that is not a current target (the message hints at `--create`); publishes `deploy.updated` |
| GET | `/v1/deploys/targets` | — | `DeployTargets { host, reportedAt, targets }`: the last host heartbeat; `host: null` and no targets when none arrived within `LIMITS.deployTargetsTtlMs` (60 s) |
| PUT | `/v1/deploys/targets` | `PutDeployTargets { host, targets: DeployTarget[] { name, running, autoApprove, urls } }` | `204`; host heartbeat (desktop `DeployService`) with the existing server containers it accepts deploys for |
| GET | `/v1/deploys/:id` | — | `Deploy`; 404 unknown |
| POST | `/v1/deploys/:id/claim` | `ClaimDeploy { host }` | `200 Deploy` (`claimed`, `claimedBy`); 409 unless `pending`; publishes `deploy.updated`. A claim with no progress for `LIMITS.deployClaimTimeoutMs` (15 min) goes back to `pending` |
| GET | `/v1/deploys/:id/bundle` | — | `200 application/gzip` stream of the bundle with `x-tesseract-sha256` (hex sha256 of the bundle, also in `Deploy.sha256`); 404 unknown deploy or bundle gone |
| POST | `/v1/deploys/:id/progress` | `DeployProgress { status: "awaiting_approval" \| "deploying", log? }` | `200 Deploy`; `log` is appended (the stored log keeps the last `LIMITS.maxDeployLogLength` = 64 KiB); 409 for a final deploy; publishes `deploy.updated`. `awaiting_approval` for longer than `LIMITS.deployApprovalTimeoutMs` (30 min) becomes `rejected` |
| POST | `/v1/deploys/:id/complete` | `CompleteDeploy { status: "deployed" \| "failed" \| "rejected", log?, urls?, error? }` | `200 Deploy`; 409 for a deploy that is already final; publishes `deploy.updated` |
| POST | `/v1/deploys/:id/cancel` | — | `200 Deploy` (`cancelled`); 409 for a final deploy; publishes `deploy.updated` (the host stops before its next step) |
| GET | `/v1/issues` | `?projectId=&status=&assignee=` (`projectId=none`: only issues without a project; omitted: all) | `Issue[]` in board order (status column, `sortOrder`, then `number` desc), at most `LIMITS.maxIssueList` = 1 000 ([issues.md](issues.md)) |
| POST | `/v1/issues` | `NewIssue` = `CreateIssue & { projectId?: string \| null }` | `201 Issue`; null or omitted `projectId` creates an issue without a project (own number sequence, identifier `ISSUE-<n>`); 404 unknown project; otherwise as `POST /v1/projects/:id/issues` |
| POST | `/v1/projects/:id/issues` | `CreateIssue { title, description?, status?, priority?, assignee?, assigneeName?, labels?, runWith? }` | `201 Issue`; 404 unknown project; 400 for `assignee: "person"` without `assigneeName` (1–64 chars, trimmed; forced null for other assignees). `number` is the next per-project sequence (never reused); status defaults to `todo` when assigned to `claude`, else `backlog`; priority `none`; top of its column. An open, non-backlog issue assigned to `claude` starts an agent run at once (`in_progress`) with `runWith { agent?, providerId?, model?, effort? }`, kept on the issue (null: the default provider at that time); a run that cannot start leaves a `system` comment instead of failing. Publishes `issue.updated` |
| GET | `/v1/issues/:id` | — | `IssueDetail` (the issue plus its last `LIMITS.maxIssueComments` = 500 comments, oldest first); 404 unknown |
| PATCH | `/v1/issues/:id` | `UpdateIssue` (any of `title`, `description`, `status`, `priority`, `assignee`, `assigneeName`, `labels`, `runWith`, `sortOrder`, `projectId`, `archived`; at least one) | `200 Issue`; `archived: true` sets `archivedAt` (the issue and its comments are kept but leave `GET /v1/issues`, which lists only archived ones with `?archived=true`; cancels a running run), `false` restores it; a `projectId` change (null: no project; 404 unknown) takes the next number of the target sequence; a status change without `sortOrder` puts it at the top of the new column; entering `done`/`canceled` sets `completedAt`, leaving clears it. Becoming assigned to Claude, open and not `backlog` starts a run; unassigning Claude or closing cancels a running one. Publishes `issue.updated` |
| DELETE | `/v1/issues/:id` | — | `200 Issue`; cancels its running agent run, deletes its comments; publishes `issue.deleted` |
| POST | `/v1/issues/:id/comments` | `CreateIssueComment { body, author?: "me" \| "claude" }` | `201 IssueComment` (default author `me`); a `me` comment on an open Claude issue with no running run and a `sessionId` starts a follow-up run resuming that session with the comment as prompt. Publishes `issue.commented` |
| POST | `/v1/issues/:id/dispatch` | `DispatchIssue { agent?, providerId?, mode?, model?, effort?, note? }` (empty body allowed) | `200 Issue`: assigns to `claude` (`backlog` → `todo`) and starts a run now with the given agent, which becomes the issue's `runWith`, or else with its `runWith`; 409 while one is running or for a closed issue; 503 without `claude` |
| GET | `/v1/processes` | `?projectId=` | `ProcessInfo[]` |
| POST | `/v1/processes` | `StartProcess { projectId, command, name?, env?, display?, port? }` | `201 ProcessInfo`; 409 when `port` is taken (message names the tracked process or pid) |
| GET | `/v1/processes/:id` | — | `ProcessInfo` |
| DELETE | `/v1/processes/:id` | `?signal=SIGTERM\|SIGKILL` (default `SIGTERM`, 400 otherwise) | `ProcessInfo` (§6.2); `SIGKILL` kills the process group at once (also escalates a SIGTERM stop in progress), state `stopped`, log line `Process killed (SIGKILL)` |
| GET | `/v1/processes/:id/logs` | `?tail=500` (1–2000) | `LogLine[]` |
| GET | `/v1/terminals` | — | `TerminalInfo[]` of the current controller lifetime (newest first) |
| POST | `/v1/terminals` | `CreateTerminal { kind: "shell"\|"claude", projectId?, cols, rows, resumeSessionId?, forkSession? }` | `201 TerminalInfo`; 503 if `claude` or PTY support is missing. `resumeSessionId` → `claude --resume <id>` under the project's account, plus `--fork-session` with `forkSession` (for a session a running agent still writes to). A `claude` terminal in a confidential project gets the confidential Claude setup (§6.1) |
| DELETE | `/v1/terminals/:id` | — | `TerminalInfo` |
| GET | `/v1/builds` | `?projectId=` | `BuildJob[]` |
| POST | `/v1/builds` | `StartBuild { projectId, target, profile? }` (`profile` default `debug`) | `201 BuildJob`; 400 if the project lacks the target; 503 if the recipe needs `wine`/`java` and it is missing |
| GET | `/v1/builds/:id` | — | `BuildJob` |
| DELETE | `/v1/builds/:id` | — | `BuildJob` (cancel) |
| GET | `/v1/builds/:id/logs` | `?tail=500` | `LogLine[]` |
| GET | `/v1/artifacts` | `?projectId=` | `Artifact[]` |
| POST | `/v1/artifacts` | `ShareArtifact { path (absolute), projectId?, name?, note? (≤ 500), agentRunId?, sessionId? }` | `201 Artifact` (`source: "agent"`): copies a regular file inside `/workspace` (realpath; not under `artifacts/` or `TESSERACT_DATA_DIR` → 403) into the artifacts dir under its own name or `name`; `projectId` defaults to the project containing the path (none → 400; unknown explicit id → 404); `platform` from the extension (`.apk`/`.aab` android, `.exe`/`.msi`/`.msix`/`.appx` windows, `.deb`/`.rpm`/`.AppImage`/`.snap` linux, `.ipa` ios, `.dmg` macos, else `file`); an unknown `agentRunId` is dropped; publishes `artifact.created` and adds a `file` inbox item (never bumped) with `artifactId`; 403 `Project <id> is confidential; sharing artifacts is disabled` when the resolved project is confidential (build artifacts are unaffected). Sent by `tesseract-controller share` |
| DELETE | `/v1/artifacts/:id` | — | `Artifact` (deleted): removes the file and row, clears `artifactId` on inbox items (their text stays), publishes `artifact.deleted` |
| GET | `/v1/artifacts/:id/download` | bearer **or** `?ticket=` | file stream (`Content-Disposition: attachment`, `X-Content-SHA256`); 404 if the file is gone |
| GET | `/v1/outputs` | `?projectId=` | `BuildOutput[] { projectId, path (project-relative), fileName, sizeBytes, platform, modifiedAt }`, newest first, at most 500: deliverables (`.apk`/`.aab`/`.ipa`/`.exe`/`.msi`/`.msix`/`.appx`/`.AppImage`/`.deb`/`.rpm`/`.snap`/`.dmg`/`.pkg`/`.zip`/`.7z`/`.tar.*`) that plain builds left under a `build`/`builds`/`dist`/`release`/`releases`/`out`/`outputs`/`make`/`artifacts` folder of a project (e.g. `android/app/build/outputs/apk/…`, `release/build/…`, `out/make/…`). Found by scanning, not indexed; skips dot-folders, `node_modules`, Gradle `intermediates`/`generated`/`tmp`, `*-unpacked`, `*.app`, symlinks and electron-builder helpers (`__uninstaller*`, `elevate.exe`); depth ≤ 10, ≤ 20 000 entries per project. Unknown `projectId` → 404 |
| GET | `/v1/projects/:id/outputs/download` | `?path=` (project-relative); bearer **or** `?ticket=` | file stream (`Content-Disposition: attachment`, single `Range` → 206); 404 unless the realpath stays inside the project and still matches the `/v1/outputs` rules |
| GET | `/v1/received` | — | `ReceivedFile[] { name, sizeBytes, receivedAt }`, newest first, at most 500: top-level regular files of `TESSERACT_TAILDROP_DIR` (`Downloads/Tesseract`), without hidden files, links and `.partial`/`.deleted` leftovers; `[]` on the `sandbox` runtime |
| GET | `/v1/received/download` | `?name=`; bearer **or** `?ticket=` | file stream (`Content-Disposition: attachment`, single `Range` → 206); 404 for anything `/v1/received` leaves out |
| GET | `/v1/taildrop/targets` | — | `TaildropTargets { available, targets: TaildropTarget[] }` from LocalAPI `file-targets`, sorted by host name; `available: false` with no targets when the LocalAPI socket is missing or fails (never an error), and always on the Tesseract Network (`TESSERACT_NET_DOMAIN` set) |
| POST | `/v1/artifacts/:id/taildrop` | `SendArtifact { targetId }` | `Artifact` once LocalAPI `file-put` accepted the file; 503 without the LocalAPI, on the Tesseract Network, or when the push fails, 404 for an unknown target, 403 when tailscaled refuses |
| GET | `/v1/ports` | — | `ListeningPorts { tailscaleIp, ports: ListeningPort[] }`: TCP ports that visible sandbox processes listen on (not the controller or VNC port), each `{ port, pid, command, processId, projectId, url, dnsUrl }`; `url` is `http://<sandbox Tailscale IPv4>:<port>`, which reaches the port over the tailnet because the userspace sidecar forwards to `127.0.0.1`; both URLs are null without Tailscale |
| GET | `/v1/usage?days=` | — | `UsageReport { generatedAt, from, to, days, totals, daily, models, projects }` from Claude Code transcripts: `days` 1–90 (default 30) UTC days ending today, `daily` has every day oldest first (zero-filled), `models`/`projects` most tokens first; assistant messages are deduped by message id + request id (also across resumed-session files), `<synthetic>` messages are skipped, only files modified in the range are read; token counts only, no dollar cost; never fails because the directory is missing |
| GET | `/v1/sessions?limit=&projectId=&all=` | — | `ClaudeSession[]` (default 20, max 200; `all=1`/`true` returns every session), newest `lastActiveAt` first, across every Claude account (`claudeAccountId`): title (its newest run's `title`, else the first real prompt, ≤120 chars), preview (last assistant text, ≤160), model, usage (including subagent transcripts), `source` `agent-run`/`terminal`/`cli`, `agentRunId` (newest run with the session id), `terminalId` (running Claude terminal: `$CLAUDE_CONFIG_DIR/sessions/<pid>.json`, else the newest transcript with the terminal's cwd written since it started), `active` (run running or terminal attached), `projectId` (the project around `cwd`: on `host` the innermost link, or the one linked package of a monorepo whose root the chat ran in; with `TESSERACT_AUTO_PROJECTS` every chat folder in an allowed root gets one within 30 s); a session a later run resumed (`resumedSessionId`) under a new id is left out, so a chat lists once, while a fork (`fork` of `POST /v1/agent/runs`) and its source are two chats: the fork's `title` and `startedAt` come from its first run, as its transcript begins with a copy of the source's (`/v1/usage` counts the copied messages once) |
| GET | `/v1/sessions/:id/messages` | — | `SessionMessages { sessionId, messages: { id, role: "user"\|"assistant", text, at }[], truncated }`: the conversation's typed prompts and assistant text in full, oldest first, the newest 200 (`truncated` when older ones were left out); tool calls, thinking, subagents and injected context are skipped; unknown id → 404 |
| POST | `/v1/sessions/:id/copy` | `CopyClaudeSession { accountId }` | `200 CopiedClaudeSession { sessionId, fromAccountId, accountId, copied }`: copies the chat's newest transcript (`projects/<cwd>/<id>.jsonl` and its `<id>/` dir) from the account dir that holds it into `accountId`'s `projects/<cwd>/`, replacing an older copy there; the source stays; a file copy on the controller's machine, nothing else of either account is read or written. `copied: false` when the account already has the newest copy. Bad id → 400, unknown account → 404, account dir missing → 400, no transcript → 404. `GET /v1/sessions` and `/v1/usage` count a copied chat once, from its newest copy |
| GET | `/v1/inbox?limit=&unread=` | — | `Inbox { items: InboxItem[], unreadCount, attentionCount }`, newest `updatedAt` first (default 100, max 500; `unread=1`/`true` → unread only); `attentionCount` = unread `needs_input` + `permission` |
| POST | `/v1/inbox/read` | `MarkInboxRead { ids: InboxId[] } \| { all: true }` | `200 InboxCounts { unreadCount, attentionCount }`; unknown ids are ignored |
| POST | `/v1/hooks/claude` | `ClaudeHookPayload` (the Claude Code hook JSON, extra fields kept) | `202`; maps `Notification`/`Stop`/`StopFailure`/`UserPromptSubmit` to inbox items (controller.md "Inbox and Claude hooks"); other events are ignored. Sent by `tesseract-controller hook` |
| GET | `/v1/push/devices` | — | `PushDevice[]`, newest `updatedAt` first |
| POST | `/v1/push/devices` | `RegisterPushDevice { token (Expo push token), platform: "ios" \| "android", name? (≤ 128), deviceId? (≤ 128, id of the phone shared by its Tesseract builds) }` | `200 PushDevice`; upserts by token (a re-registered token keeps `createdAt`) and deletes the other tokens with the same `deviceId`. Unread `completed`/`failed`/`needs_input`/`permission`/`file` inbox items are then pushed to every device through `TESSERACT_PUSH_URL` (controller.md "Inbox and Claude hooks") |
| DELETE | `/v1/push/devices/:token` | — | `PushDevice` (removed); invalid token → 400, unknown → 404 |
| GET | `/v1/push/live-activities` | — | `LiveActivityToken[]`, newest `updatedAt` first |
| POST | `/v1/push/live-activities` | `RegisterLiveActivity { kind: "activity" \| "push-to-start", token (hex, 32-512 chars), activityId? (≤ 128, null for push-to-start), pinned? (sent by older apps, ignored) }` | `200 LiveActivityToken`; upserts by token (stored lower-case, `createdAt` kept). The controller then mirrors `IslandState` into the phone's Live Activity through ActivityKit pushes when `TESSERACT_APNS_*` is set (controller.md "Live Activities") |
| DELETE | `/v1/push/live-activities/:token` | — | `LiveActivityToken` (removed); invalid token → 400, unknown → 404 |

Push registrations (devices and Live Activity tokens) are leases: pushes reach a phone even when it cannot reach the controller, so one not registered again within 24 h is deleted instead of pushed to. The app registers again when it comes to the foreground.

| GET | `/v1/display` | — | `DisplayStatus` |
| GET | `/v1/display/screenshot` | — | `image/png` of the virtual display; 503 without a display |
| GET | `/v1/display/browser` | — | `BrowserStatus { available, tabs: BrowserTab[] }`: Chromium `page` targets from the DevTools endpoint `http://127.0.0.1:$TESSERACT_CHROMIUM_DEBUG_PORT/json/list` (1.5 s timeout, `devtools://` pages dropped), in Chromium's order so `tabs[0]` is the current tab; `phoneUrl` rewrites an http(s) URL whose host is `localhost`, `*.localhost`, `127.0.0.0/8`, `0.0.0.0` or `[::1]` to the sandbox Tailscale IPv4 (else its MagicDNS name, as `/v1/ports`) keeping port/path/query/hash, passes other http(s) URLs through, and is null for other schemes or local URLs without Tailscale; an unreachable endpoint is `{ available: false, tabs: [] }`, never an error |
| GET | `/v1/display/windows` | — | `DisplayWindowList { windows: DisplayWindow[] }`, `DisplayWindow { id (hex like `0x03a00004`), title, app (WM_CLASS class or null), pid (or null), active, minimized }`: `wmctrl -lp` order (oldest first) minus docks, desktops, menus, splashes, tooltips, notifications and `_NET_WM_STATE_SKIP_TASKBAR` windows; `active` from the root's `_NET_ACTIVE_WINDOW`, `minimized` = `_NET_WM_STATE_HIDDEN`; 503 without a display |
| POST | `/v1/display/windows/:id/activate` | — | `204`; raises and focuses the window, restoring it when minimized (`wmctrl -ia`). Id not matching `^0x[0-9a-f]+$` → 400, not in the list above → 404, no display → 503 |
| POST | `/v1/display/windows/:id/close` | `CloseDisplayWindow { force? }` (body optional) | `204`; asks the window to close (`wmctrl -ic`, the app may still prompt or refuse); `force: true` disconnects its X client instead (`xdotool windowkill`). Errors as for `activate` |
| GET | `/v1/agent/runs` | `?projectId=&archived=&all=` | `AgentRun[]` newest first (max 200; `all=1`/`true` returns every run; clients list chats created in the last `LIMITS.recentChatDays` (30) days by default and send `all` for the full history): without `archived` (or `0`/`false`) only runs that are not archived, with `archived=1`/`true` only archived ones; running runs are never archived |
| POST | `/v1/agent/runs` | `StartAgentRun { projectId?, prompt, agent?, providerId?, mode?, model?, effort?, attachmentIds?, brainContextIds?, resumeSessionId?, fork?, handoff?, autoTitle?, needsMe? }` | `201 AgentRun`; 503 without `claude` (or `opencode`). `agent: "opencode"` runs `opencode run --format json --dir <cwd>` (cwd and `$PWD` = the project, else the workspace) with the prompt on stdin: `mode` `plan` → `--agent plan`, `bypassPermissions` (its default, stored) → `--auto`, `acceptEdits` → opencode's own permission rules; `model` must be `provider/model` (`OPENCODE_MODEL_PATTERN`) → `--model`; `effort` (one of the model's levels; 400 without `model`) → `--model <model>#<effort>`; image/pdf attachments → `--file <path>`, others listed in the prompt; `resumeSessionId` → `--session <id>`. `fork` (`{ runId }` or `{ sessionId }`, 400 together with `resumeSessionId`) starts a new chat from a copy of another one, which stays as it is: everything up to and including that run's reply, or the whole session. The new run has `sessionId: null` until the agent reports the copy's id, `resumedSessionId: null` and `forkedFromSessionId`/`forkedFromRunId`; provider, account, directory and project are found as for a follow-up, while its title, "changes" baseline and tokens are its own. Claude: `--resume <id> --fork-session`, with `--resume-session-at <uuid>` for a run: the last main-conversation assistant message in the session's newest transcript written by the run's `endedAt` (without one, the newest turn copies the whole session and an older one is 409). The other agents fork only from the chat's newest finished reply (else 409). OpenCode: `--session <id> --fork`. Codex: `codex exec … fork <id>`. Antigravity: `session/fork` of `agy acp`, then `--conversation <copy>`. Cursor has no fork, so its chat store (`chats/<md5 of the directory>/<id>/store.db`) is copied under a new id, then `--resume=<copy>`. When the copy for these two fails, the run fails and the source is not continued. Unknown run → 404; a running run or one without a session → 409. `handoff` (`{ runId }`, needs `providerId`; 400 together with `resumeSessionId` or `fork`) continues a copy of a chat with another provider, e.g. when the first one is out of usage. The other agent cannot load the session, so the chat is sent as text ahead of the prompt (messages, summarized tool calls, attached and edited files, how the last turn ended; long chats are shortened) in a `<tesseract-handoff>` block marked as background. Directory, project, title and brain contexts come from the copied chat. The copied chat, its runs and its session file are only read; just its `autoResumeAt` is cleared, so two agents do not work on the same task. The new run has `forkedFromSessionId`/`forkedFromRunId` like a fork; a source run with another provider is what tells a handoff from one. The run's own provider or another `projectId` → 400, a non-Claude provider in a confidential project → 400, an unknown run → 404, a running run or one without a session → 409. Its events (`text`, `tool_use` with the tool's result, `step_finish` tokens, `error`) map to `AgentRunEvent`s; with no result message, the run settles on exit with the last text as `result` and the summed step tokens as `usage`, failing on an `error` event. No Claude account, hooks or transcript lookup; 400 in a confidential project. Claude runs: 404 for an unknown attachment. `mode` → `--permission-mode` (else `TESSERACT_CLAUDE_PERMISSION_MODE`; stored as `null`). `model` (an alias such as `opus`, or a full name such as `claude-opus-4-6`) → `--model <model>` (else none: the account's default; stored as `null`); it may change between turns of one session. `effort` (`low` \| `medium` \| `high` \| `xhigh` \| `max`) → `--effort <level>` (else none: the model's default; stored as `null`). Attachments are stored on the run as full `Upload`s; for non-audio ones the run gets `--add-dir <uploads dir>` and the stdin prompt gains `\n\nAttached files (read them with the Read tool):\n- <path> (<mimeType>)` lines. Audio attachments are not listed (the transcript is the prompt); they stay on the run for replay. In a confidential project (also when resuming) the run gets the confidential Claude setup (§6.1), and its `autoTitle` call's system prompt adds a rule against names, emails, URLs, hostnames and keys. `AgentRun.title`: a resumed run starts with the newest title of its session's runs. With `autoTitle: true`, on new chats and follow-ups alike, a separate `claude -p --model haiku --output-format json --no-session-persistence --tools "" --strict-mcp-config --disable-slash-commands --setting-sources ""` call (cwd: the temp dir, the run's account, no hook args) gets the first 4,000 prompt characters on stdin (a follow-up's also the current title and the last turn's prompt and end of reply, 2,000 characters each) and its reply, cleaned to one line of at most 80 characters, is saved as `title` (publishes `agent.updated`). Other agents title their own chats: their usual run command in `plan` mode with the chat's model, in an empty temp folder, with the instructions in the prompt. On failure `title` stays as it was |
| POST | `/v1/uploads` | `CreateUpload { name, mimeType, data /* base64 */ }` (body limit 28 MiB) | `201 Upload`; 400 for invalid base64, an empty file or more than 20 MiB decoded. `name` → last path segment without control characters or leading dots, ≤ 200 UTF-8 bytes (extension kept), fallback `upload`; `mimeType` → lower-cased essence (`application/octet-stream` when malformed); `kind` = `image` (`image/*`), `pdf` (`application/pdf`), `audio` (`audio/*`), else `file` |
| GET | `/v1/uploads/:id/content` | bearer **or** `?ticket=` | file stream with the stored `Content-Type`, `Content-Disposition` `inline` (image/pdf/audio) or `attachment` (file), `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`; single `Range: bytes=` requests get 206 (players that issue several range requests need bearer auth, a ticket is single-use); 404 if the file is gone |
| GET | `/v1/tts` | — | `TtsStatus { supported, voices: [{ id, name, accent, quality, sizeBytes, installed, installing, progress, error }] }`: the English Piper voices for read aloud; `supported` is false outside Linux x64/arm64 |
| POST | `/v1/tts/voices/:id/install` | — | `202 TtsStatus`; downloads the voice (and the Piper engine with the first one) in the background into `<data dir>/piper`, pinned by sha256; poll `GET /v1/tts`; 404 unknown voice, 503 unsupported computer |
| DELETE | `/v1/tts/voices/:id` | — | `200 TtsStatus`; deletes the downloaded voice, and the Piper engine once no voice is left; 404 unknown voice, 409 while it downloads |
| POST | `/v1/tts/script` | `CreateSpeechScript { text (≤500,000), runId?, sessionId? }` | `200 SpeechScript { text }`: the markdown reply retold as one spoken paragraph by the provider of the run (Claude for a `sessionId` from outside Tesseract, on that session's account, or without either). Claude answers with `haiku` in the same tool-less call as run titles; the others in `plan` mode in an empty temp folder with a small model (name with haiku/mini/nano/flash/lite, same service as the chat's model), else the chat's model, at `low` effort where listed. It gets the first 24,000 characters and the run's prompt as context, 30 s at most; the last 50 are kept in memory. A one-line reply of plain words (≤280) comes back unchanged. 404 unknown run, 409 provider turned off, 503 when it fails; clients then read the reply itself |
| POST | `/v1/tts/speech` | `SynthesizeSpeech { voice, text (≤4000), rate? (0.5–2.5) }` | `200 audio/wav`; two run at a time; 404 unknown voice, 409 not downloaded, 503 when Piper fails. A client's saved voice is `""` (automatic), `device`, `piper:<id>` or a device voice id (`resolveReadAloudVoice`) |
| POST | `/v1/transcriptions` | `CreateTranscription { uploadId, language?, provider? }` | `200 Transcription { uploadId, text, language, durationMs, engine, fallbackReason }`; 404 unknown upload, 400 not audio, invalid `language` (ISO-639-1, region suffix dropped, `auto` = detect) or `No speech detected` (empty after dropping `[BLANK_AUDIO]`-style markers), 503 when the STT profile is `off` (`Speech-to-text is off (select a profile in the desktop app)`), when no engine is configured or it fails (message says which env vars to set). One transcription runs at a time; others wait in FIFO order (`busy`/`queued` in `GET /v1/stt`). whisper.cpp: `[ionice -c3] [nice -n <nice>]` prefix per profile (skipped when the binary is missing), ffmpeg → 16 kHz mono WAV in a temp dir, `whisper-cli -m <model> -t <threads> -l <lang\|auto> -oj`, 5 min timeout each, `durationMs` from the WAV. openai-compatible: multipart `file`, `model`, `response_format=verbose_json`, `language?` with `Authorization: Bearer`, 5 min timeout; a non-JSON reply is used as plain text. `provider: "gemini"` (default `native`): JSON `POST https://generativelanguage.googleapis.com/v1beta/models/<TESSERACT_GEMINI_STT_MODEL>:generateContent` with `x-goog-api-key`, the audio as `inline_data` (`audio/mp4`/`audio/x-m4a` sent as `audio/m4a`) and a verbatim-transcript instruction (language hint included), `temperature: 0`, 5 min timeout, outside the FIFO queue and regardless of the profile; empty text → 400 `No speech detected`. When no Gemini key is set (saved from an app or `tesseract --gemini-key`) or Gemini fails (network, HTTP error — 429 reported as quota/rate limit, 401/403/400 `API_KEY_INVALID` as a rejected key), the native engine (profile check included) answers and `fallbackReason` says why; if it cannot either, 503 with both reasons. `fallbackReason` is null otherwise |
| GET | `/v1/stt` | — | `SttStatus`: selected profile, every profile's tuning and whether its model file exists, the engine and model a transcription would use now (`ready`/`reason`), `cpus` (`os.availableParallelism()` capped by the cgroup v2 `cpu.max` quota), `busy`, `queued`, `gemini { configured /* a key is set */, model, source: "settings" \| "env" \| null }` (the key itself is never returned) |
| PUT | `/v1/stt` | `UpdateStt { profile?: SttProfile, geminiApiKey?: string \| null }` (at least one) | `200 SttStatus`; stores the profile (key `stt.profile`) and the Gemini key (key `stt.geminiApiKey`, trimmed, 1–256 printable ASCII without spaces; `null` deletes it) in the `settings` table and publishes `stt.updated` when something changed; 400 for an unknown profile, an invalid key or an empty body |
| GET | `/v1/providers` | — | `ProviderSettings { providers, defaultSelection, handoff? }` as last checked (`handoff: true` = this controller takes `StartAgentRun.handoff`; older ones leave it out); checks older than 5 min are renewed in the background and arrive as `providers.updated`. Built-in providers (id = agent kind) come first; Claude and OpenCode start enabled. A check runs only `--version`, sign-in and model commands, never a prompt, and leaves `launchArgs` out |
| POST | `/v1/providers` | `CreateProvider { agent, name, id?, enabled?, accentColor?, config?, env? }` | `201 ProviderSettings`; another provider of an agent, e.g. a second Codex account. 400 for Claude (it has accounts), 409 for a taken or reserved id (`refresh`, `default`) |
| PATCH | `/v1/providers/:id` | `UpdateProvider` | `ProviderSettings`; omitted fields stay, lists replace the saved one. Secret variables come back as `value: null`; one sent without a value keeps the saved one |
| DELETE | `/v1/providers/:id` | — | `ProviderSettings`; deletes an added provider with its secrets, resets a built-in one. Deleting the default goes back to Claude |
| POST | `/v1/providers/refresh` | `{ id? }` (empty body allowed) | `ProviderSettings` after checking that provider, or all enabled ones, now |
| PUT | `/v1/providers/default` | `ProviderSelection { providerId, model, effort }` | `ProviderSettings`; what a run without `agent`, `providerId` and `model` uses. When that provider is off: the first ready one, else the first enabled |
| GET | `/v1/brain` | `?projectId=` | `BrainContext[]` (no text), last changed first: saved contexts that chats can start from ([controller.md](controller.md#brain)) |
| POST | `/v1/brain` | `{ from: { runId } \| { sessionId }, title? } \| { title, content (≤60,000), projectId? }` | `201 BrainContext`. `from` summarizes that chat in the background: `state: "writing"` now, `brain.updated` with `ready` or `failed` later. 404 unknown chat, 409 nothing to summarize or 500 contexts reached, 503 agent not installed |
| GET | `/v1/brain/:id` | — | `BrainContextDetail`: the context with its Markdown `content` and the `path` of its file |
| PATCH | `/v1/brain/:id` | `{ title?, content?, projectId? }` (at least one) | `BrainContextDetail`; 409 while `writing`, or when it would leave a confidential project |
| POST | `/v1/brain/:id/refresh` | `{ from? }` | `202 BrainContext`; works a chat (default: the one it was last written from) into the context. When that fails the old text stays, with `error` set |
| DELETE | `/v1/brain/:id` | — | the deleted `BrainContext`; its file goes too, chats that used it are untouched |
| GET | `/v1/agent/runs/search` | `?q=&limit=` (`q` 2–256 characters, `limit` 1–100, default 30) | `AgentRunSearch { matches: [{ run, excerpt }] }`: non-archived chats with a prompt or reply that contains every word of `q` in one message (any case; no thinking, tool calls or output), one per chat, newest first; `run` is the chat's newest run, `excerpt` one line around the match |
| POST | `/v1/agent/runs/archive` | `ArchiveAgentRuns { ids: AgentRunId[] (1–500), archived: boolean } \| { all: true, archived: boolean, projectId? }` | `200 { count }` = runs whose archived state changed; `archived: true` sets `archivedAt` to now, `false` clears it; `all` covers every finished run (of `projectId`); running runs and unknown ids are skipped; publishes `agent.updated` per changed run |
| POST | `/v1/agent/runs/delete` | `DeleteAgentRuns { ids: AgentRunId[] (1–500) } \| { all: true, projectId?, archived?: boolean }` | `200 { count }` = runs deleted for good with their events (one transaction; inbox items keep their row with `agentRunId: null`); `all` covers every finished run, only archived ones with `archived: true`, only non-archived ones with `false`; running runs and unknown ids are skipped; publishes `agent.deleted` when `count > 0` |
| GET | `/v1/agent/runs/:id` | — | `AgentRun & { events: AgentRunEvent[] }` |
| DELETE | `/v1/agent/runs/:id` | — | `AgentRun` (cancel) |
| POST | `/v1/agent/runs/:id/answer` | `AnswerAgentQuestion { questionId, answers: string[][] \| null }` | `AgentRun`. Claude runs use `--input-format stream-json --permission-prompt-tool stdio`; an `AskUserQuestion` request sets `AgentRun.pendingQuestion { id, questions: [{ question, header, multiSelect, options: [{ label, description }] }] }` (the run stays `running`, publishes `agent.updated`, adds a `needs_input` inbox item) until answered. `answers` has one list per question (labels and/or own text; exactly one entry unless `multiSelect`), `null` skips. 400 for a wrong shape, 409 when the question is no longer open. Other permission requests are refused. Verdict runs are unattended and cannot ask; opencode runs do not support questions |
| POST | `/v1/agent/runs/:id/needs-me` | `MarkAgentRun { needsMe }` | `AgentRun`: the newest run of that run's chat, which carries the mark (`AgentRun.needsMe`); works while it runs; publishes `agent.updated` per changed run. `StartAgentRun.needsMe` marks a chat from the start; a follow-up without it takes the mark over from the turn before. 404 unknown run |
| POST | `/v1/agent/runs/:id/auto-resume` | `AutoResumeAgentRun { enabled }` | `AgentRun`. A run that failed on a provider's usage limit has `limitResetsAt` when the provider named the reset time, and `autoResumeAt` while the controller waits to continue the chat (on by default). `false` stops the wait, `true` starts it again, right away once the limit has reset. 404 unknown run; 409 without `limitResetsAt`, for an archived run, or once the chat has gone on |
| GET | `/v1/agent/runs/:id/shells` | — | `AgentShell[]` `{ id, command, running }`: shells Claude started in a live run, found through the process tree by stdout pointing at `…/tasks/<id>.output`; includes ones that ended since they were first listed; `[]` once the run is over |
| GET | `/v1/agent/runs/:id/shells/:shellId/log` | — | `AgentShellLog { text, truncated }`: the last 128 KiB of the shell's output; 404 for a shell the run has not listed |
| GET | `/v1/projects/:id/run-targets` | — | `RunTargetInfo[]`: run targets offered for the project, unavailable ones with `reason` ([app-runs-and-emulator.md](app-runs-and-emulator.md) §1.1); 404 unknown project |
| POST | `/v1/projects/:id/app-runs` extras | `StartAppRun.dartDefines` / `args` | `flutter-*` targets only (400 otherwise); appended to `flutter run` as `--dart-define=K=V` then args ([app-runs-and-emulator.md](app-runs-and-emulator.md) §1.2) |
| GET | `/v1/app-runs` | `?projectId=` | `AppRun[]` of the current controller lifetime, newest first |
| POST | `/v1/projects/:id/app-runs` | `StartAppRun { target, port? }` | `201 AppRun`; 400 target not offered; 503 target unavailable (message = `reason`); 409 port taken or a `starting`/`ready` run of that target exists |
| GET | `/v1/app-runs/:id` | — | `AppRun` |
| DELETE | `/v1/app-runs/:id` | `?signal=SIGTERM\|SIGKILL` | `AppRun` once its processes stopped; `SIGKILL` kills their groups at once (also for a run that already ended while its processes still exit) |
| POST | `/v1/app-runs/:id/actions` | `AppRunActionRequest { action: "reload" \| "restart" \| "focus" }` | `200 AppRun`; 409 not `ready` or action unsupported; 502 the action failed |
| GET | `/v1/runtime` | — | `RuntimeList { entries: RuntimeEntry[] }` for the desktop Processes page: running processes, non-final app runs, running agent runs and terminals, Chromium browser processes not owned by a tracked process, Xvnc (`vnc`/`xvnc`; listed `stopped`/`fatal`… from `supervisorctl status` when not running) and open VNC bridge sessions (`vnc`/`session-<n>`). `RuntimeEntry { kind: "process" \| "app-run" \| "agent-run" \| "terminal" \| "browser" \| "vnc", id, name, detail, pid, projectId, startedAt, state, cpuPercent, memoryBytes, supervised, canStop }`; CPU % since the previous listing (since start on the first) and RSS summed over the process group (browser: process tree) from `/proc`, null when unknown; `supervised` = supervisord restarts it after a kill |
| DELETE | `/v1/runtime/:kind/:id` | `?signal=SIGTERM\|SIGKILL` | `RuntimeEntry` after the stop (`state` `stopped`/`killed`/`cancelled`/`exited`/`closed`, or `stopping` if it outlived the wait); 404 unknown kind, id or an entry that no longer runs. Per kind: controller.md [Runtime control](controller.md#runtime-control) |
| GET | `/v1/android` | — | `SandboxAndroidStatus { linked, hostId, emulator, adbSerial, adbConnected, shared }` (the tunnels to the host emulator and shared emulators) |
| GET | `/v1/ios` | — | `SandboxIosStatus { linked, hostId, available, booted, tunnels, runs, requests }`: the linked Mac host daemon's Simulator, its Metro listeners, the `*-ios` runs announced to it and the last 20 link requests (`IosLinkRequest`, newest first) |
| POST | `/v1/ios/installs` | `InstallOnSimulator { artifactId }` | `202 IosLinkRequest` (`running`): sends `install` over the iOS link; the host downloads the artifact (`.tar.gz`/`.tgz`/`.zip` with an `.app`) from `/v1/artifacts/:id/download` with the link token and may ask the user first; the outcome lands in `GET /v1/ios` `requests` (`succeeded` + `bundleId`, or `failed` + `error`; 30 min without a `result` → failed). 404 unknown artifact, 503 no iOS link |
| POST | `/v1/events` | `StatusEvent` (without `ts`) | `202` — lets the in-sandbox agent publish SPEC §8.1 status events |

`command` in `StartProcess` is `string` (run via `bash -lc` in the project dir)
or `string[]` (exec directly). `display: true` sets `DISPLAY=$TESSERACT_DISPLAY` and `ELECTRON_DISABLE_SANDBOX=1` (the sandbox cannot run Chromium's setuid sandbox; `spec.env` may override it).
CORS allows `GET, POST, DELETE` with `Authorization, Content-Type` and exposes
`Content-Disposition, X-Content-SHA256`.

### 5.3 WebSocket endpoints (all `?ticket=`)

| Path | Direction / frames |
|---|---|
| `/v1/events` | server → client JSON `ServerEvent` (see 5.4), first frame `hello`; server sends `{type:"ping"}` every 25 s, client may send `{type:"pong"}` (`EventsClientMessage`) |
| `/v1/terminals/:id/stream` | client → server JSON `TerminalClientMessage`: `{type:"input",data}` · `{type:"resize",cols,rows}`; server → client JSON `TerminalServerMessage`: `{type:"output",data}` · `{type:"exit",code}`. On attach the server first replays the scrollback (≤ 256 KiB) as one `output` message. Sessions survive client disconnects. |
| `/v1/processes/:id/logs/stream` | server → client `ProcessLogStreamMessage`: `{type:"log", line: LogLine}` · `{type:"exit", code}` (replays last 200 lines first) |
| `/v1/builds/:id/logs/stream` | `LogStreamMessage`: first `{type:"build", build}`, then the replay, `log` lines, `build` on every state/stage change, `exit` |
| `/v1/agent/runs/:id/stream` | server → client `{type:"event", event: AgentRunEvent}` · `{type:"run", run: AgentRun}` (replays prior events first) |
| `/v1/android/link` | host daemon → controller (host dials out): JSON `AndroidLinkHostMessage` `hello` · `emulator` · `devices` (shared emulators) · `refuse` · `pong`; controller → host `AndroidLinkSandboxMessage` `open {streamId, device?}` · `ping` (every 20 s). A newer link closes the older with 4000 |
| `/v1/ios/link` | host daemon → controller (host dials out): `IosLinkHostMessage` `hello` · `simulator {available, booted}` · `tunnels` · `progress {requestId, stage}` · `result {requestId, ok, error, bundleId?}` · `pong`; controller → host `IosLinkSandboxMessage` `ping` · `runs {runs: IosRun[]}` · `openUrl {requestId, url, expoSdkVersion?}` · `install {requestId, artifactId}`. The controller sends `runs` on connect and on every change of its `expo-ios` runs, `ping` every 20 s; requests still open when the link closes fail. A newer link closes the older with 4000 ([ios-simulator-macos.md](ios-simulator-macos.md) §3) |
| `/v1/ios/link/streams/:id?port=` | **binary** raw TCP bytes between a Mac connection to `127.0.0.1:<port>` (`ios_…`) and `127.0.0.1:<port>` in the sandbox; opened by the host per accepted connection. The controller closes it with 4003 (and a reason) unless an iOS link is up, `port` is the Metro port of a running `*-ios` app run and fewer than 64 streams are open; 400 on upgrade for an invalid `port`. Bytes before the TCP connect are buffered (≤ 4 MiB); Metro not listening closes it; a run that ends closes its streams |
| `/v1/android/link/streams/:id` | **binary** raw adb bytes between the sandbox tunnel connection `:id` (`adb_…`) and the host emulator's (or a shared emulator's) adbd; opened by the host after `open`, within 10 s |
| `/v1/display/vnc` | **binary** RFB bridge to `TESSERACT_VNC_HOST:TESSERACT_VNC_PORT` (echo `Sec-WebSocket-Protocol: binary` when offered; used by noVNC) |

Upgrades fail with 401 (missing/used/expired ticket), 404 (unknown target) or
400 (not an upgrade). Log, run and terminal streams close with **1000** once their
target has ended; 1011 means the stream could not be set up. A socket whose
send buffer exceeds 16 MiB is closed by the server (abnormal close): clients
reconnect with a fresh ticket and rely on the replay. Client frames are capped at 1 MiB.

### 5.4 Core types (authoritative names; zod schemas live in `@tesseract/protocol`)

```ts
type ProjectRuntime = "sandbox" | "host";  // host: tesseract --unsafe-repo, no sandbox; older controllers omit it ("sandbox")
type Health = { ok: true; version: string; protocolVersion: 1; sandboxId: string; runtime: ProjectRuntime;
                service?: ClaimService; name?: string; localSandbox?: string };  // localSandbox: host runtime only
type Ticket = { ticket: string; expiresAt: string /* ISO */ };

type ToolVersion = { name: string; version: string | null };   // node, bun, git, python3, java, wine, claude, adb …
type DisplayStatus = {
  display: string; available: boolean; width: number | null; height: number | null;
  vnc: { available: boolean; port: number; password: string | null };   // available = an RFB banner was read
  webPath: "/ui/vnc";
};
type BrowserTab = { id: string; title: string; url: string; phoneUrl: string | null };  // phoneUrl: opens over the tailnet
type BrowserStatus = { available: boolean; tabs: BrowserTab[] };                        // tabs[0] = current tab
type SandboxStatus = {
  sandboxId: string; runtime: ProjectRuntime; hostname: string; version: string; startedAt: string; uptimeSec: number;
  resources: {
    cpu: { cores: number; load1: number; load5: number; load15: number };     // cgroup-aware
    memory: { totalBytes: number; usedBytes: number };                        // cgroup-aware
    disk: { path: string; totalBytes: number; usedBytes: number };
  };
  display: DisplayStatus;
  tools: ToolVersion[];
  counts: { projects: number; runningProcesses: number; activeBuilds: number; terminals: number; agentRuns: number };
};
type TailscaleUser = { id: string; loginName: string; displayName: string; profilePicUrl: string | null };
type TailnetNode = { hostName: string; dnsName: string | null /* no trailing dot */; os: string | null;
                     tailscaleIps: string[]; online: boolean };
type Identity = {
  sandboxId: string;
  tailscale: {
    available: boolean;                      // LocalAPI reachable OR serve identity headers present
    source: "serve" | "localapi" | "none";   // how `viewer` was resolved ("none" when viewer is null)
    tailnet: string | null;                  // MagicDNS suffix, e.g. "tail1234.ts.net"
    viewer: TailscaleUser | null;            // the caller
    viewerNode: TailnetNode | null;          // the caller's device (LocalAPI whois only)
    owner: TailscaleUser | null;             // user owning the node the sandbox is reachable through
    node: TailnetNode | null;                // that node (LocalAPI status Self)
  };
};
type AgentContextFile = { name: string /* relative to .agent, e.g. "projects/app/CURRENT_TASK.md" */;
                          path: string /* absolute */; sizeBytes: number; modifiedAt: string;
                          truncated: boolean; content: string };
type AgentContext = { files: AgentContextFile[] };

type Framework = "expo" | "react-native" | "electron" | "vite" | "next" | "node" | "android" | "python" | "flutter" | "unknown";  // flutter: pubspec.yaml with `sdk: flutter`, no package.json
type PackageManager = "bun" | "pnpm" | "yarn" | "npm";
type BuildTarget = "electron-linux" | "electron-windows" | "android-apk" | "web" | "script";
type BuildProfile = "debug" | "release";
type GitSummary = { branch: string | null; dirty: boolean; ahead: number; behind: number;
                    lastCommit: { sha: string; subject: string; date: string } | null };
type Project = { id: string; name: string; path: string; framework: Framework;
                 packageManager: PackageManager | null; scripts: string[];
                 dependenciesInstalled: boolean | null;  // false: deps declared, node_modules missing
                 buildTargets: BuildTarget[]; git: GitSummary | null;
                 confidential: boolean;  // confidential: name is always the id, never package.json's
                 claudeAccountId: string | null;  // null: the default Claude account
                 runtime: ProjectRuntime;  // host: the agent edits the host repository at `path` directly
                 kind?: ProjectKind;       // older controllers omit it; unknown values parse as "unknown"
                 source?: ProjectSource }; // "claude": linked from a Claude Code chat (TESSERACT_AUTO_PROJECTS); older controllers omit it
type ProjectKind = "expo" | "react-native" | "flutter" | "electron" | "next" | "vite" | "android" | "bun" | "node"
                 | "python" | "rust" | "go" | "unknown";  // framework, but node → bun (bun lockfile or bunfig.toml), unknown → rust (Cargo.toml) / go (go.mod)
type ProjectSource = "claude" | "user";
type ClaudeAccountProfile = { id: string /* "claude" | "claude-<n>" */; primary: boolean; present: boolean /* dir mounted */;
                              loggedIn: boolean; account: ClaudeAccount | null; subscriptionType: string | null;
                              credentialsExpiresAt: string | null; settingsPresent: boolean; configDir: string };
type ClaudeCommand = { name: string /* without "/", e.g. "deploy", "git:commit" */; description: string;
                       kind: "skill" | "command"; source: "builtin" | "managed" | "user" | "project" };
type GitFileStatus = { path: string; index: string; worktree: string };
type GitCommit = { sha: string; subject: string; author: string; date: string };
type CreateProject = { name: string;      // 1–128 chars; directory = projectIdFromName(name) ("My App" → "my-app")
                       gitUrl?: string;   // https|ssh|git|file URL or user@host:path, no leading "-", ≤ 2048
                       branch?: string;   // git ref pattern: no leading "-", "/" or ".", no ".."
                       confidential?: boolean }; // marks the project confidential; name is then a pseudonym

type LogLine = { seq: number; ts: string; stream: "stdout" | "stderr" | "system"; text: string };

type ProcessState = "starting" | "running" | "exited" | "failed" | "stopped" | "orphaned";
type ProcessInfo = { id: string; projectId: string | null; name: string; command: string | string[];
                     cwd: string; pid: number | null; port: number | null; display: boolean;
                     state: ProcessState; exitCode: number | null; startedAt: string; endedAt: string | null };

type TerminalKind = "shell" | "claude";
type TerminalInfo = { id: string; kind: TerminalKind; projectId: string | null; title: string; cwd: string;
                      pid: number | null; cols: number; rows: number; state: "running" | "exited";
                      exitCode: number | null; createdAt: string };

type BuildState = "queued" | "running" | "succeeded" | "failed" | "cancelled";
type Artifact = { id: string; projectId: string; buildId: string | null; fileName: string; path: string;
                  sizeBytes: number; sha256: string; platform: string;
                  source: "build" | "agent" /* agent: shared with `tesseract-controller share` */;
                  agentRunId: string | null; note: string | null; createdAt: string };
type ShareArtifact = { path: string; projectId?: string; name?: string; note?: string; agentRunId?: string; sessionId?: string };
type TaildropTarget = { id: string /* node StableID */; hostName: string; dnsName: string | null; os: string | null; online: boolean };
type TaildropTargets = { available: boolean; targets: TaildropTarget[] };
type ReceivedFile = { name: string; sizeBytes: number; receivedAt: string };
type SendArtifact = { targetId: string };
type BuildJob = { id: string; projectId: string; target: BuildTarget; profile: BuildProfile; state: BuildState;
                  stage: string | null /* usually install|compile|package|collect */;
                  progress: number | null /* fraction 0..1 */; startedAt: string | null; endedAt: string | null;
                  createdAt: string; artifacts: Artifact[]; error: string | null };

type AgentRunState = "running" | "succeeded" | "failed" | "cancelled";
type AgentRunMode = "plan" | "acceptEdits" | "bypassPermissions";
type AgentRunModel = "opus" | "sonnet" | "haiku" /* `--model` aliases */;
type UploadKind = "image" | "pdf" | "audio" | "file";
type Upload = { id: string /* upl_… */; name: string; mimeType: string; kind: UploadKind; sizeBytes: number;
                path: string /* absolute, inside the sandbox */; createdAt: string };
type CreateUpload = { name: string /* ≤ 255 */; mimeType: string; data: string /* base64, ≤ 20 MiB decoded */ };
type SttProvider = "native" | "gemini";
type CreateTranscription = { uploadId: string; language?: string /* ISO-639-1 hint */; provider?: SttProvider /* default native */ };
type Transcription = { uploadId: string; text: string; language: string | null; durationMs: number | null;
                       engine: string /* "whisper.cpp" | "openai-compatible" | "gemini" */;
                       fallbackReason: string | null /* why Gemini was skipped for the native engine */ };
type SttProfile = "off" | "eco" | "balanced" | "performance";
// whisper.cpp tuning (cpus = SttStatus.cpus):
//   off: no transcriptions (503) · eco: base, 2 threads, nice 19 + ionice -c3
//   balanced: base, max(2, cpus/4) threads, nice 10 · performance: small, min(cpus, max(4, cpus/2)) threads, nice 0
type SttProfileInfo = { id: SttProfile; model: string | null /* ggml name, null for off */; threads: number; nice: number;
                        available: boolean /* ggml-<model>.bin in TESSERACT_WHISPER_MODELS_DIR; true for off */ };
type SttStatus = { profile: SttProfile; profiles: SttProfileInfo[] /* STT_PROFILES order */;
                   engine: "whisper.cpp" | "openai-compatible" | null; ready: boolean; reason: string | null;
                   model: string | null /* after the TESSERACT_WHISPER_MODEL fallback; TESSERACT_STT_MODEL for openai-compatible */;
                   cpus: number; busy: boolean; queued: number;
                   gemini: { configured: boolean; model: string;
                             source: "settings" /* saved from an app or tesseract --gemini-key */ | null } };
type UpdateStt = { profile?: SttProfile; geminiApiKey?: string | null /* null forgets the saved key */ };
type AgentRunUsage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number;
                       totalTokens: number /* sum of the four */ };
type AgentRun = { id: string; projectId: string | null; prompt: string;
                  agent: AgentKind /* "claude" | "codex" | "opencode" | "antigravity" | "cursor"; older rows: "claude" (migration: agent_runs.agent) */;
                  providerId: string | null /* null = the agent's built-in provider (migration: agent_runs.provider_id) */;
                  mode: AgentRunMode | null /* null = TESSERACT_CLAUDE_PERMISSION_MODE */;
                  model: AgentRunModel | string | null /* Claude alias, or opencode provider/model; null = the agent's default */;
                  effort: string | null /* null = the model's default (migration: agent_runs.effort) */; attachments: Upload[];
                  sessionId: string | null; claudeAccountId: string | null /* null: before accounts (primary) */;
                  resumedSessionId?: string | null /* the `resumeSessionId` it started with; links a follow-up to its chat */;
                  forkedFromSessionId?: string | null; forkedFromRunId?: string | null /* set on a fork's first run (migration: agent_runs.forked_from_*); always sent (null when not a fork), so clients read a missing field as a controller that cannot fork */;
                  state: AgentRunState;
                  startedAt: string; endedAt: string | null;
                  usage: AgentRunUsage | null /* from Claude's `result` message; null until it ends */;
                  result: string | null; error: string | null;
                  archivedAt: string | null /* set while archived; never on a running run */ };
type StartAgentRun = { projectId?: string; prompt: string /* ≤ 200 000 */; agent?: AgentKind /* default "claude" */; mode?: AgentRunMode;
                       model?: AgentRunModel /* claude */ | string /* opencode: provider/model */;
                       effort?: string /* claude: low..max; opencode: a level of `model` */;
                       attachmentIds?: string[] /* ≤ 10 upload ids */;
                       resumeSessionId?: string /* AGENT_SESSION_ID_PATTERN */;
                       fork?: { runId: string } | { sessionId: string } /* not with resumeSessionId */;
                       handoff?: { runId: string } /* a copy for another provider; needs providerId, not with resumeSessionId or fork */ };
type AgentRunEvent =
  | { kind: "text"; seq: number; ts: string; text: string }
  | { kind: "tool_use"; seq: number; ts: string; tool: string; summary: string }
  | { kind: "tool_result"; seq: number; ts: string; tool: string | null; isError: boolean; summary: string }
  | { kind: "system"; seq: number; ts: string; text: string };

type InboxKind = "needs_input" | "permission" | "completed" | "failed" | "status" | "file";   // first two: Claude is blocked on a human; file: a shared artifact
type InboxItem = { id: string /* inb_ */; kind: InboxKind; title: string; body: string; projectId: string | null;
                   sessionId: string | null; agentRunId: string | null; terminalId: string | null;
                   artifactId: string | null /* file items; null once the artifact is deleted */;
                   createdAt: string; updatedAt: string; readAt: string | null };

// Sync back (sandbox → host), see sync-back.md. SyncPath: relative POSIX, no `..`/`.`/empty segments, no `\`, never `.git`.
type SyncFileChange = { path: string; kind: "added" | "modified" | "deleted"; sha256: string | null; size: number | null;
                        discardable?: boolean /* baseline restorable: always for added; else its blob is stored */ };
type SyncDiscard = { paths?: string[] /* omitted = every change */ };
type SyncDiscardResult = { discarded: string[]; unavailable: string[] /* no blob */; backupPath: string | null; changes: SyncChanges };
type SyncHost = { name: string; lastSeenAt: string; online: boolean; linked: boolean;
                  changes?: number /* host files changed since the last push/get, from the heartbeat */ };
type SyncChanges = { projectId: string; baselineAt: string | null /* never pushed */; changes: SyncFileChange[];
                     totalBytes: number; host: SyncHost | null; lastGetAt?: string | null /* last get since the push */ };
type SyncFileStat = { path: string; kind: "added" | "modified" | "deleted"; insertions: number; deletions: number; binary: boolean;
                      oldMode: "100644" | "100755" | "120000" | null; newMode: "100644" | "100755" | "120000" | null;
                      oldSize: number | null; newSize: number | null };
type SyncResult = { added: number; modified: number; deleted: number; conflicts: string[];
                    snapshotId: string | null; hostPath: string | null;
                    /* get only: */ files?: SyncFileStat[]; insertions?: number; deletions?: number; gitFiles?: number;
                    syncedAt?: string; previousSyncAt?: string | null; backupPath?: string | null };
type SyncRequest = { id: string /* sync_ */; projectId: string; kind: "pull" | "revert" | "get" /* get: host → sandbox */;
                     status: "pending" | "claimed" | "applied" | "failed" | "cancelled";
                     paths: string[] | null /* null = all */; force: boolean; source: "mobile" | "desktop" | "cli";
                     claimedBy: string | null; result: SyncResult | null; error: string | null;
                     createdAt: string; updatedAt: string };

// Sandbox deploys (sandbox → server container through the desktop host), see server-containers.md.
type DeployKind = "compose" | "dockerfile";
type DeployStatus = "pending" | "claimed" | "awaiting_approval" | "deploying"  // active (DEPLOY_ACTIVE_STATUSES)
                  | "deployed" | "failed" | "rejected" | "cancelled";
type DeployTarget = { name: string /* server container name */; running: boolean; autoApprove: boolean; urls: string[] };
type DeployTargets = { host: string | null /* null: no heartbeat within 60 s */; reportedAt: string | null; targets: DeployTarget[] };
type Deploy = { id: string /* dep_ */; container: string; app: string /* DEPLOY_APP_PATTERN */; kind: DeployKind;
                sourcePath: string; projectId: string | null; port: number | null; hostname: string | null /* needs port */;
                create: boolean /* host creates the container if missing, always after approval */;
                cpus: number | null; memoryMb: number | null /* limits for a created container; null: host default */;
                status: DeployStatus; sha256: string; bytes: number; claimedBy: string | null;
                log: string /* tail of the host output, ≤ 64 KiB */; urls: string[]; error: string | null;
                createdAt: string; updatedAt: string };

// Project issues, see issues.md.
type IssueStatus = "backlog" | "todo" | "in_progress" | "in_review" | "done" | "canceled";  // board order; done/canceled are closed
type IssuePriority = "none" | "urgent" | "high" | "medium" | "low";
type IssueAssignee = "me" | "claude" | "person";
type Issue = { id: string /* iss_ */; projectId: string | null /* null: no project */; number: number /* per project, shown by issueIdentifier(): <PROJECT>-<n> or ISSUE-<n> */;
               title: string; description: string /* markdown */; status: IssueStatus; priority: IssuePriority;
               assignee: IssueAssignee | null; assigneeName: string | null /* set iff assignee is "person" */; labels: string[]; sortOrder: number /* lower first in its column */;
               agentRunId: string | null; agentState: AgentRunState | null; sessionId: string | null;
               createdAt: string; updatedAt: string; completedAt: string | null };
type IssueComment = { id: string /* isc_ */; issueId: string; author: "me" | "claude" | "system"; body: string;
                      agentRunId: string | null; createdAt: string };
type IssueDetail = Issue & { comments: IssueComment[] };

type PushDevice = { token: string /* ExponentPushToken[…] */; platform: "ios" | "android"; name: string | null;
                    deviceId: string | null; createdAt: string; updatedAt: string };
type PushData = { url: "/inbox"; sandboxId: string; itemId: string; kind: InboxKind; artifactId: string | null; verdictId: string | null; sessionId: string | null; agentRunId: string | null; terminalId: string | null; projectId: string | null };  // `data` of each push

type LiveActivityTokenKind = "activity" | "push-to-start";
type LiveActivityToken = { kind: LiveActivityTokenKind; token: string /* hex */; activityId: string | null;
                           pinned?: boolean; createdAt: string; updatedAt: string };
// Rendered by the iOS Live Activity / Android ongoing notification; the `content-state` of every ActivityKit push
type IslandRunState = "running" | "completed" | "failed" | "cancelled";
type IslandRun = { id: string; title: string /* first prompt line, ≤ 60 */; project: string | null /* project name */;
                   state: IslandRunState; startedAt: string; tokens: number | null;
                   waiting?: boolean /* waits for an answer */; reply?: string | null /* latest reply, one line, ≤ 140 */;
                   question?: IslandQuestion | null };
type IslandQuestion = { id: string; text: string /* ≤ 140 */; options: string[] /* 1-4 exact labels, ≤ 40 each */ };  // single, single-choice only
type IslandCommand = { id: string /* process or build id */; label: string; project: string | null; state: string };
type IslandUsage = { todayTokens: number; weekTokens: number; runsToday: number; messagesToday: number };  // 0 when unknown
type IslandState = { sandboxId: string; sandboxName: string; runs: IslandRun[]; commands: IslandCommand[];
                     usage: IslandUsage; updatedAt: string };

type StatusEvent = { project: string | null; status: string; platform?: string; stage?: string;
                     message: string; ts: string };      // SPEC "structured status"

type ExitMessage = { type: "exit"; code: number | null };  // null: killed by a signal / unknown

type ServerEvent =
  | { type: "hello"; protocolVersion: 1; sandboxId: string }
  | { type: "ping" }
  | { type: "status"; event: StatusEvent }
  | { type: "process.updated"; process: ProcessInfo }
  | { type: "terminal.updated"; terminal: TerminalInfo }
  | { type: "build.updated"; build: BuildJob }
  | { type: "artifact.created"; artifact: Artifact }
  | { type: "artifact.deleted"; id: string }
  | { type: "agent.updated"; run: AgentRun }  // also on archive/unarchive
  | { type: "agent.deleted"; ids: string[] }  // AgentRunIds removed by POST /v1/agent/runs/delete
  | { type: "inbox.updated"; item?: InboxItem; unreadCount: number; attentionCount: number }  // item: added or bumped; absent after mark-read
  | { type: "project.updated"; project: Project }
  | { type: "project.deleted"; id: string }  // ProjectId moved out by DELETE /v1/projects/:id
  | { type: "stt.updated"; stt: SttStatus }  // PUT /v1/stt changed the profile or the Gemini key
  | { type: "providers.updated"; settings: ProviderSettings }  // settings or a check's findings changed; never has secret values
  | { type: "sync.updated"; request: SyncRequest }  // a sync request was created, claimed, completed, cancelled or timed out
  | { type: "sync.changed"; projectId: string }  // the sync-back baseline moved (push, ack or get), or (sandbox runtime) a pushed project's files drifted from it: a recursive watch on `projects/` (ignoring `.git`, `node_modules`) re-reads `SyncChanges` 1.5 s after the last edit and publishes when the changed set moved, so clients never poll it
  | { type: "deploy.updated"; deploy: Deploy }  // a deploy was created, claimed, progressed, completed, cancelled or timed out
  | { type: "issue.updated"; issue: Issue }  // created, edited, or moved by its agent run
  | { type: "issue.deleted"; id: string; projectId: string | null }  // DELETE /v1/issues/:id or its project was deleted
  | { type: "issue.commented"; comment: IssueComment; projectId: string | null }
  | { type: "brain.updated"; context: BrainContext }
  | { type: "brain.deleted"; id: string }
  | { type: "app.updated"; run: AppRun };  // an app run changed state

// App runs and the host Android emulator: full rules in app-runs-and-emulator.md
type RunTarget = "web-dev" | "expo-device" | "expo-web" | "expo-android" | "expo-ios" | "rn-android"
               | "flutter-web" | "flutter-linux" | "flutter-android" | "electron-dev" | "test";
type AppRunState = "starting" | "ready" | "failed" | "stopped" | "exited";
type AppRunAction = "reload" | "restart" | "focus";
type AppViewer =
  | { kind: "url"; url: string | null; localUrl: string }
  | { kind: "deeplink"; devClientUrl: string | null; expoGoUrl: string; manifestUrl: string }
  | { kind: "display" } | { kind: "android"; serial: string }
  | { kind: "ios"; udid: string | null /* the linked host's booted Simulator */ } | { kind: "none" };
type RunTargetInfo = { target: RunTarget; label: string; dir: string | null /* workspace package of a monorepo */; available: boolean; reason: string | null;
                       viewer: AppViewer["kind"]; actions: AppRunAction[] };
type AppRun = { id: string /* app_ */; projectId: string; target: RunTarget; dir: string | null; state: AppRunState; port: number | null;
                processIds: string[]; viewer: AppViewer | null /* set once ready */; actions: AppRunAction[];
                error: string | null; startedAt: string; readyAt: string | null; endedAt: string | null };
type EmulatorState = "unavailable" | "stopped" | "starting" | "running" | "stopping" | "failed";
type EmulatorInfo = { state: EmulatorState; avd: string | null; serial: string | null; managed: boolean;
                      isolated: boolean /* in its own netns; sandbox android targets need it */;
                      width: number | null; height: number | null; startedAt: string | null; error: string | null };
type AndroidLinkInfo = { configured: boolean; sandboxUrl: string | null; connected: boolean; lastError: string | null };
type EmulatorIsolationMode = "netns" | "none"; // EMULATOR_ISOLATION_MODES, TESSERACT_EMULATOR_ISOLATION
type HostAndroidStatus = { available: boolean; reason: string | null; sdkRoot: string | null;
                           isolation: EmulatorIsolationMode; avds: string[];
                           scrcpy: boolean; ffmpeg: boolean; emulator: EmulatorInfo; link: AndroidLinkInfo;
                           stream: AndroidStreamSettings; devices: AndroidDevice[] };
// Defaults (DEFAULT_ANDROID_STREAM): h264, 8 Mbit/s, 60 fps, maxSize null, key frame every 2 s, JPEG q 5, device null
type AndroidStreamSettings = { encoding: "h264" | "mjpeg"; bitRate: number /* 250 000..50 000 000 bps */;
                               maxFps: number /* 1..120 */; maxSize: number | null /* 160..4096, null: the viewer's */;
                               keyFrameInterval: number /* 1..10 s */; jpegQuality: number /* ffmpeg -q:v 2..31 */;
                               device: string | null /* adb serial, null: the host emulator */ };
type AndroidDevice = { serial: string; state: string /* "device" | "unauthorized" | "offline" … */;
                       kind: "emulator" | "genymotion" | "network" | "usb"; model: string | null; hostEmulator: boolean };
type SharedEmulator = { serial: string /* host emulator-<port> */; model: string | null };
type SandboxAndroidStatus = { linked: boolean; hostId: string | null; emulator: EmulatorInfo | null;
                              adbSerial: string | null; adbConnected: boolean;
                              shared: (SharedEmulator & { adbSerial: string; adbConnected: boolean })[] };
// WS frames: AndroidLinkHostMessage / AndroidLinkSandboxMessage (§5.3), AndroidScreenClientMessage /
// AndroidScreenServerMessage (§5.7); DeviceScreenClientMessage / DeviceScreenServerMessage are the same schemas,
// used by /v1/ios/screen too

// Stop routes: `?signal=` STOP_SIGNALS = ["SIGTERM", "SIGKILL"] (StopSignal, StopSignalQuerySchema; default SIGTERM)

// iOS Simulator on a macOS host daemon: full rules in ios-simulator-macos.md
type SimState = "unavailable" | "shutdown" | "booting" | "booted" | "shutting_down" | "failed";
type SimDevice = { udid: string; name: string; runtime: string /* "iOS 26.0" */; state: SimState;
                   widthPt: number | null; heightPt: number | null; scale: number | null; error: string | null };
type IosLinkInfo = AndroidLinkInfo;
type IosTunnel = { port: number; listening: boolean; connections: number; error: string | null };
type IosInstallRequest = { id: string /* ins_… */; artifactId: string; fileName: string; sizeBytes: number; sha256: string;
                           udid: string; state: "pending" | "approved" | "rejected" | "expired" | "installing" | "installed" | "failed";
                           bundleId: string | null; createdAt: string; expiresAt: string; error: string | null };
type HostIosStatus = { available: boolean; reason: string | null;
                       reasonCode: "disabled" | "not_macos" | "no_xcode" | "no_idb" | null; xcode: string | null;
                       idb: boolean; isolation: "none"; devices: SimDevice[]; booted: SimDevice | null;
                       link: IosLinkInfo; tunnels: IosTunnel[]; installs: IosInstallRequest[] };
type IosRun = { port: number /* 1024..65535 */; scheme: string | null };
type IosLinkRequest = { id: string /* ior_… */; type: "openUrl" | "install"; url: string | null; artifactId: string | null;
                        state: "running" | "succeeded" | "failed"; stage: "awaiting_confirmation" | "downloading" | "installing" | "installing_expo_go" | "opening" | null; bundleId: string | null;
                        error: string | null; createdAt: string; endedAt: string | null };
type SandboxIosStatus = { linked: boolean; hostId: string | null; available: boolean; booted: SimDevice | null; tunnels: IosTunnel[];
                          runs: IosRun[]; requests: IosLinkRequest[] };
type InstallOnSimulator = { artifactId: string };
// Defaults (DEFAULT_IOS_STREAM): h264, 6 Mbit/s, 60 fps, maxSize null, key frame every 2 s, JPEG q 7
type IosStreamSettings = Omit<AndroidStreamSettings, "device">; // same fields and limits; UpdateIosStream = Partial<IosStreamSettings>
// WS frames: IosLinkHostMessage / IosLinkSandboxMessage (§5.3)
```

Identity resolution (controller): `viewer` comes from the Tailscale Serve headers
`Tailscale-User-Login` / `-Name` / `-Profile-Pic` (RFC 2047 values decoded) only when the
request arrives from loopback (serve proxies from `127.0.0.1`), matched against the LocalAPI
user list for `id` (else `id` = login name) → `source: "serve"`. Otherwise the controller asks
the LocalAPI on `TESSERACT_TAILSCALE_SOCKET` (`GET /localapi/v0/whois?addr=<ip:port>` of the
TCP peer) → `source: "localapi"`. `owner`, `node` and `tailnet` come from
`GET /localapi/v0/status` (`Self`, `User[Self.UserID]`, `MagicDNSSuffix`), cached 30 s.
Every LocalAPI call has a 1.5 s timeout. The identity is informational: the bearer token
stays the only authentication.

IDs: type prefix (`prc_`, `trm_`, `bld_`, `art_`, `run_`, `inb_`, `upl_`, `sync_`, `app_` app runs, `adb_` adb tunnel streams, `ios_` iOS tunnel streams, `ins_` iOS installs, `ior_` iOS link requests, `dep_` deploys, `iss_` issues, `isc_` issue comments) + 10 random characters of
lowercase Crockford base32 (`0-9a-z` without `i l o u`), e.g. `bld_7f3k2q9xa1`.
Validators accept any `<prefix>[A-Za-z0-9_-]{1,64}`. Timestamps: ISO-8601 UTC strings.

`@tesseract/protocol` also exports: `LIMITS` (§6), the constants above as arrays
(`BUILD_TARGETS`, `PROCESS_STATES`, …), list and query schemas, the stream message
schemas (`ProcessLogStreamMessage`, `LogStreamMessage`, `AgentStreamMessage`,
`EventsClientMessage`), `CreateProjectResponse`, `restPaths`/`wsPaths`/`uiPaths`
builders and server-side `routePatterns`, pairing helpers (`buildPairingLink`,
`parsePairingLink`, `parseBaseUrl`), and `projectIdFromName`.

**Compatibility.** A client MUST check `protocolVersion` on `GET /v1/health` and on
the events `hello`; `@tesseract/client` raises `ProtocolVersionError` and ends the
events stream on a mismatch. Unknown event types and fields are ignored, but a new
value in an existing enum fails the whole payload parse, so adding enum values is
a breaking change.

### 5.5 Build recipes (controller-side)

`<pm>` = package manager from the lockfile (`bun.lock(b)`, `pnpm-lock.yaml`,
`yarn.lock`, `package-lock.json`; npm by default). `<exec>` = its project-local
runner: `npx --yes=false`, `pnpm exec`, `yarn run`, `bunx --no-install`. Every step
runs as `bash -lc` in the project dir. `install` = `<pm> install`, only when
`package.json` has dependencies. `compile` (Electron) = `<pm> run build`, only if a
`build` script exists that does not itself call electron-builder/forge.

| Target | Offered when | Steps | Artifacts collected from |
|---|---|---|---|
| `electron-linux` | `electron-builder` or `@electron-forge/cli` in deps | install → compile → `<exec> electron-builder --linux AppImage --x64 --publish never` | `<out>/*.AppImage`, `<out>/*.deb` (`<out>` = `build.directories.output`, default `dist`) |
| `electron-windows` | same | same with `--win nsis --x64`, env `WINEPREFIX`, `WINEARCH=win64`, `WINEDEBUG=-all`, `WINEDLLOVERRIDES=mscoree,mshtml=`, `DISPLAY`; requires `wine` | `<out>/*.exe` except `*__uninstaller*` |
| (Forge, no electron-builder) | `@electron-forge/cli` | install → compile → `<exec> electron-forge make --platform linux\|win32 --arch x64` | `out/make/**`: `*.AppImage`, `*.deb`, `*.rpm`, `linux/**/*.zip` / `*.exe`, `*.msi`, `*.appx`, `win32/**/*.zip` |
| `android-apk` | `expo` dep + `app.json`/`app.config.*`, or `android/gradlew` | install → `<exec> expo prebuild --platform android --no-install` (only without `android/`) → `cd android && sh ./gradlew assembleDebug\|assembleRelease --no-daemon --console=plain`; env `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `JAVA_HOME`; requires `java`. After the build (any outcome) deletes the intermediate build dirs: `android/build`, `android/app/build`, `android/app/.cxx` and every `android/build`/`android/.cxx` of a package in `node_modules` (flat, scoped and `.pnpm/*/node_modules/`), never through a symlink | `android/app/build/outputs/apk/**/<profile>/**/*.apk` |
| `web` | `build` script and framework ≠ electron | install → `<pm> run build` | first existing dir of `dist`, `build`, `out`, `web-build`, zipped |
| `script` | `build` script | install → `<pm> run build` | none (logs only) |

Profile `debug` adds `-c.compression=store` to electron-builder. Stages are reported
(`install`, `compile`, `package`, `collect`); `progress` is a fraction. Collection only
takes files modified after the build started (minus 2 s), so outputs of earlier
builds are ignored; no match fails the build. Each file is copied to
`/workspace/artifacts` with the predictable name (`platform` = `linux|windows|android|web`,
`version` from `package.json`, else `0.0.0`) and its sha256. Builds run one at a time (FIFO).

### 5.6 WebView bridge (`/ui` pages ↔ embedding app)

Names live in `@tesseract/protocol/bridge` (`PAGE_MESSAGES`, `PAGE_STATES`, `INPUT_MODES`,
`VNC_ACTIONS`, `PageInsets`; zod-free so
the pages can import it). Pages post to `window.ReactNativeWebView.postMessage`
(JSON string) and, when framed, `parent.postMessage(message, "*")`:

| Message | From → to | Payload |
|---|---|---|
| `terminal-state`, `vnc-state`, `android-state`, `ios-state` | page → app | `{ type, state, code?, reason? }`, `state` ∈ `connecting\|connected\|disconnected\|exited\|error`; `code` = exit code on `exited`; `vnc-state` adds `inputMode`; `reason` on `disconnected` (e.g. the host's `error` message such as `The emulator is not running`) |
| `terminal-need-ticket`, `vnc-need-ticket`, `android-need-ticket`, `ios-need-ticket` | page → app | `{ type }` (terminal adds `session`) after the page's socket dropped |
| `vnc-action` | page → app | `{ type, action }`, `action` ∈ `browser\|paste` (the user tapped the key row's **URL** or **Paste** key) |
| `tesseract-reconnect` | app → page | native: injected `window.tesseract.reconnect(ticket)`; web: `postMessage({ type: "tesseract-reconnect", ticket })` to the frame |
| `tesseract-input-mode` | app → page | `window.tesseract.setInputMode(mode)` / `{ type, mode }`, `mode` ∈ `trackpad\|touch`; switches without reconnecting (VNC page only) |
| `tesseract-insets` | app → page | `window.tesseract.setInsets({ top, bottom })` / `{ type, top, bottom }`, CSS px ≥ 0 covered by the app's floating chrome (VNC and Android pages) |
| `tesseract-paste` | app → page | `window.tesseract.paste(text)` / `{ type, text }`, the phone clipboard's non-empty text; the VNC page sets it as the remote clipboard and types it into the focused field (VNC page only) |

The app verifies the sender origin (the sandbox base URL), answers `*-need-ticket`
with a fresh ticket (automatically, up to 4 times with backoff, and again when the app
returns to the foreground), and never reconnects after `exited` or `error`.
`viewOnly=1` in the VNC fragment disables input. Pages validate every app → page call and
ignore malformed ones; `window.tesseract` always has all four methods (no-ops where a page
does not support them).

VNC page input: `input=trackpad|touch` in the fragment (default `trackpad`), then
`tesseract-input-mode` at runtime. **trackpad**: a layer over the screen captures touches and
drives a drawn pointer kept on the remote screen: one-finger drag moves it relatively
(≈60 % of the screen width per swipe across the page, accelerated when fast), tap = left
click, two-finger tap = right click, two-finger drag = wheel, tap then press-and-drag =
left-button drag; noVNC gets synthetic mouse/wheel events on its canvas. **touch**:
noVNC's own touch gestures act under the finger and no pointer is drawn. Embedded (any
host), the page hides its own top bar (the app shows status) and starts the key row with
**⌨** (toggle the phone keyboard), **URL** and **Paste** (post `vnc-action`; view-only keeps only **URL**); `tesseract-insets` pads
the screen below the app's header (`top`) and the key row above its bottom chrome (`bottom`).

Android page (`/ui/android` on the host daemon, fragment `ticket`, optional `maxSize` and `serial`): it
asks for `codec=h264` when WebCodecs `VideoDecoder` supports `avc1`, decodes H.264 with the SPS/PPS put
in front of each key frame and skips to the next key frame when the decoder queue holds more than
6 frames; a decoder error closes the socket and the next connect asks for JPEG. Pointer
events are touches (multi-touch, pointer ids 0..9) in the last `meta`/`size` space, the wheel
scrolls, the bottom bar is ◁ ○ ▢ ⌨ ⟳ (back, home, recents, keyboard, rotate). Embedded, it hides
its top bar; `tesseract-insets` pads the screen (`top`) and the bottom bar (`bottom`). A host `error`
message ends the socket and is reported as `disconnected` with `reason`.

The iOS page (`/ui/ios`, fragment `ticket`, optional `maxSize` and `udid`) is the same script and asks for
`codec=h264` the same way (the Electron emulator panel too). Before configuring, the decoder checks
`VideoDecoder.isConfigSupported` for the stream's real `avc1.PPCCLL` (read from the SPS); an unsupported codec counts
as a decoder error, so the next connect asks for JPEG.

### 5.7 Host shell API (`tesseract-controller host serve`)

Same JSON error format, `/v1` prefix and terminal protocol as the controller, so
`/ui/terminal` and `TesseractClient` work against it unchanged (the host serves its own variant of the page, below). One
credential, sent as `Authorization: Bearer` on every call: the **host token** (from `host pair`, compared in constant
time), or a **device token** from a claim, which opens the same routes except managing device tokens and publishing
desktop screens. In the table, *token* means either; *host token* means only the host token. There is no PIN or
session (removed December 2026; daemons from before it answer 401 with "unlock with the PIN", which the clients
report as out of date).

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| GET | `/v1/health` | — | — | `HostHealth { ok, service: "host-shell", version, protocolVersion, hostId, name? }` |
| POST | `/v1/auth/ticket` | token | — | `Ticket` (one-time, 60 s) |
| POST | `/v1/auth/claim` | — | `ClaimRequest` | `ClaimResponse`, as §5.2 with `svc: "host-shell"`; the device token stands in for the host token. The host workspace controller serves the §5.2 route with `svc: "host-workspace"` |
| GET | `/v1/auth/devices` | host token | — | `ControllerDeviceList` |
| DELETE | `/v1/auth/devices/:id` | host token | — | `204` |
| GET | `/v1/host/workspace` | token | — | `HostWorkspaceAccess { url, token, name, projects: { id, path }[] }`: how to reach the host workspace controller (§3), i.e. the pairing URL and token of `host workspace pair` and the repositories linked into it; 404 before it has a token, 503 when it can't be read (e.g. no Tailscale IPv4). The phone pairs it from here once the host is paired (stored as an extra sandbox entry linked to the active sandbox's host, not made active) and shows a sandbox project's **This computer** section when the workspace has a project with the same id |
| POST | `/v1/host/docker` | token | header `x-tesseract-docker` (`HOST_DOCKER_SPEC_HEADER`): JSON `HostDockerSpec { args: string[] (1–256), env?: { NAME: value } (names `^[A-Z][A-Z0-9_]{0,63}$`), timeoutMs? (≤ 1 h, default 30 min) }`; body: the command's stdin (up to `LIMITS.maxDeployBundleBytes` + 64 MiB) | `200 application/x-ndjson` of `HostDockerMessage`: `{ type: "stdout"\|"stderr", data }` per line, then one `{ type: "exit", code, timedOut }`; runs `docker <args>` on the host (PATH plus Homebrew's prefixes on macOS, current Docker context) and kills it on timeout or when the caller disconnects; 400 for a missing or invalid spec. The desktop app manages a Tesseract server's [server containers](server-containers.md#on-a-tesseract-server) through it |
| GET | `/v1/terminals` | token | — | `TerminalInfo[]` (newest first) |
| POST | `/v1/terminals` | token | `CreateHostTerminal` = `CreateTerminal` with no `projectId` (else 400), optional `confidential` (a project id: the pseudonym of a confidential project, `kind: "claude"` only, else 400; Claude then gets the confidential Claude setup of §6.1, its prompt after the host one), optional `cwd` (absolute host folder; 400 if relative, 404 if not a directory) or `container` (a server container name, `DEPLOY_CONTAINER_PATTERN`; only with `kind: "shell"` and no `cwd`, else 400: runs `docker exec -it -u root -w /root tesseract-ct-<container> /bin/bash -l`, title `Container · <container>`). `kind: "shell"` runs the configured login shell (`$SHELL -l`); `kind: "claude"` needs `cwd` (else 400) and runs the user's own `claude` (their PATH and `~/.claude` login, no sandbox account env) through `<$SHELL> -ilc` (`/bin/sh` when `$SHELL` is not POSIX), with `--append-system-prompt` saying it runs in the user's real repository, not a sandbox; without `claude` on that PATH the terminal prints that Claude Code isn't installed and exits 127 | `201 TerminalInfo` (`projectId: null`, `kind` as requested, `title` `Host · <hostname>`, `Host · <hostname> · <folder name>` or for claude `Claude · Host · <hostname> · <folder name>`, `cwd` the given folder or `$HOME`) |
| GET | `/v1/terminals/:id` | token, or `?ticket=` | — | `TerminalInfo`; a ticket is only checked, not used up, so `/ui/terminal` reads its terminal and then streams with the same ticket |
| DELETE | `/v1/terminals/:id` | token | — | `TerminalInfo` (SIGHUP to the group) |
| WS | `/v1/terminals/:id/stream?ticket=` | ticket | §5.3 terminal frames | scrollback replay, survives disconnects; an attached stream stays open after its session expires |
| GET | `/ui/terminal` | — | — | the controller's xterm page (`host-terminal.html`, same `terminal.ts`) marked `data-origin="host"`: an amber strip under the bar reads `On this computer` (`Claude Code on this computer` for claude) `· <hostId> · <cwd>`, from `GET /v1/health` and `GET /v1/terminals/:id?ticket=`, so it is never mistaken for a sandbox terminal; the sandbox page has no strip |
| GET | `/v1/android` | token | — | `HostAndroidStatus`; a missing tool gives `available: false` + `reason`, never an error; `isolation` is the daemon's mode, `emulator.isolated` whether the current emulator runs in its own netns (a non-isolated one is not linked: streams get `refuse`) |
| POST | `/v1/android/emulator` | token | `StartEmulator { avd, coldBoot?, wipeData? }` | `202 EmulatorInfo` (`starting`); 409 unless `stopped`/`failed`; 404 unknown AVD; 503 not `available` |
| DELETE | `/v1/android/emulator?signal=` | token | — | `EmulatorInfo` (`stopping`, then `stopped`; the isolated emulator's namespace is swept and its runtime dir removed). `signal=SIGKILL` kills the emulator processes at once (an adopted one's are found with `ps`, `adb emu kill` only when none is found); default `SIGTERM`; anything else 400 |
| POST | `/v1/android/link` | token | `LinkSandbox { sandboxUrl (http/https, no userinfo or fragment), token }` | `200 AndroidLinkInfo`; stored in `state.json` as `androidLink`, the daemon (re)connects to the sandbox's `/v1/android/link` |
| DELETE | `/v1/android/link` | token | — | `AndroidLinkInfo` (cleared, link closed) |
| GET | `/v1/android/devices` | token | — | `AndroidDevice[]` from `adb devices -l` (`[]` without adb) |
| GET | `/v1/android/stream` | token | — | `AndroidStreamSettings` |
| PUT | `/v1/android/stream` | token | `UpdateAndroidStream` (any `AndroidStreamSettings` fields) | `AndroidStreamSettings`; stored in `state.json` as `androidStream`. Also `tesseract-controller host stream [--json] [--stdin]` (the desktop app uses it). On a change (this route, or `state.json` rewritten, watched with a 150 ms debounce) every open screen whose session would differ moves to a new session: it gets a new `meta` (maybe another `codec`) and keeps its socket |
| GET | `/v1/android/toolchain` | token | — | `HostToolchain { platform, android: { configured, path, source, adb, emulator, candidates }, java: { configured, path, source, candidates } }`: the Android SDK and JDK of the host. `configured` is the folder saved through `PUT` (null: automatic); `path` is the one in effect: saved, else the daemon's env (`TESSERACT_ANDROID_SDK_ROOT`, `ANDROID_HOME`, `ANDROID_SDK_ROOT`; `JAVA_HOME`), else the first usable candidate. Candidates are existing folders: those env vars, the Tesseract SDK, Android Studio's SDK (`~/Library/Android/sdk`, `~/Android/Sdk`), Homebrew's `android-commandlinetools`, `/opt/android-sdk`; for Java Android Studio's bundled JBR, Homebrew `openjdk@17`, `/Library/Java/JavaVirtualMachines/*`, `/usr/lib/jvm/*`. `usable` = has `platform-tools/adb` / `bin/java` |
| PUT | `/v1/android/toolchain` | token | `UpdateHostToolchain { androidSdkRoot?: string \| null, javaHome?: string \| null }` (absolute folder; null = automatic; omitted = unchanged) | `HostToolchain`; stored in `state.json` as `toolchain`. 400 when the folder does not exist; 409 when the SDK changes while the emulator is starting, running or stopping. A saved SDK replaces `TESSERACT_ANDROID_SDK_ROOT`/`TESSERACT_ADB` for the emulator at once. New host terminals get `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `JAVA_HOME` and `PATH` (JDK `bin`, SDK `platform-tools`, `emulator`, `cmdline-tools/latest/bin` first) from the effective toolchain, before the login shell's profile runs; `host workspace serve` applies the same at its start. The desktop app edits it in Preferences → Android while the active machine is remote |
| WS | `/v1/android/screen?ticket=&maxSize=&serial=&codec=` | ticket | client → daemon `AndroidScreenClientMessage` `touch` · `scroll` · `key` · `text` · `rotate`; daemon → client `AndroidScreenServerMessage` `meta` (with `codec`) · `size` · `error` + binary video | an adb device's screen via scrcpy: `serial` (default: the settings' `device`, else the host emulator; only the host emulator needs `running`), `codec=h264` when the viewer decodes H.264. With settings `encoding: "h264"` and `codec=h264`, scrcpy's H.264 is forwarded as is: each binary message is a flags byte (`ANDROID_H264_FLAGS`: 1 config, 2 key frame) + an Annex B access unit; else ffmpeg turns it into one JPEG per message. scrcpy gets `video_bit_rate`, `max_fps`, `max_size` and `i-frame-interval` from the settings. Viewers of the same device, codec and settings share one session, sized by the first viewer's `maxSize` (default 1280, at least 160, at most the settings' `maxSize`); a late H.264 viewer gets the config and the frames since the last key frame (≤ 8 MiB); a viewer with > 512 KiB buffered skips frames until the next key frame; query checked before the ticket is used; per-viewer pointer ids, lifted when a viewer leaves |
| GET | `/ui/android` | — | — | the Android screen page (fragment `#ticket=…&maxSize=…&serial=…`, same bridge as `/ui/vnc`) |
| GET | `/v1/ios` | token | — | `HostIosStatus`; `available: false` + `reasonCode` (`disabled` without `TESSERACT_IOS`, `not_macos`, `no_xcode`, `no_idb`) + `reason`, never an error; `isolation` is always `none` |
| POST | `/v1/ios/simulator` | token | `BootSimulator { udid }` | `202 SimDevice` (`booting`; `simctl boot` then `simctl bootstatus`, 5 min → `failed`); 404 unknown device, 409 unless `shutdown`/`failed`, 503 not `available` |
| DELETE | `/v1/ios/simulator?signal=` | token | — | `SimDevice` (`shutting_down`, then `shutdown`) of the booted device (409 none); its screens get `error`. `signal=SIGKILL` also drops tunnel connections and kills the device's `launchd_sim` / `idb_companion` (`ps`) before `simctl shutdown` |
| POST, DELETE | `/v1/ios/link` | token | `LinkSandbox` (POST) | `IosLinkInfo`; stored as `iosLink`, the daemon (re)dials `<sandboxUrl>/v1/ios/link`; POST is 503 when iOS is off or not on macOS |
| GET | `/v1/ios/installs` | token | — | `IosInstallRequest[]` of this daemon run, newest first |
| POST | `/v1/ios/installs/:id` | token | `DecideIosInstall { approve }` | `IosInstallRequest` (`approved` remembers the sha256 in `iosApprovedBundles`, or `rejected`); 404 unknown, 409 not `pending` |
| GET | `/v1/ios/stream` | token | — | `IosStreamSettings` |
| PUT | `/v1/ios/stream` | token | `UpdateIosStream` (any `IosStreamSettings` fields) | `IosStreamSettings`; stored in `state.json` as `iosStream`. On a change every open iOS screen whose session would differ moves to a new session: it gets a new `meta` (maybe another `codec`) and keeps its socket (`state.json` is not watched for iOS) |
| WS | `/v1/ios/screen?ticket=&maxSize=&udid=&codec=` | ticket | `DeviceScreenClientMessage` up, `DeviceScreenServerMessage` `meta` (with `codec`) · `size` · `error` + binary video down | the booted (or `udid`) device. With `tesseract-simcap` (`TESSERACT_SIMCAP`), settings `encoding: "h264"` and `codec=h264`, its H.264 (no B-frames) is forwarded as on Android: each binary message is a flags byte (`ANDROID_H264_FLAGS`: 1 config, 2 key frame) + an Annex B access unit; otherwise ffmpeg turns it into one JPEG per message (`codec: "mjpeg"`). simcap gets `--bitrate`, `--fps` and `--keyint-sec` from the settings and `--max-side` = the session's size. Without simcap, when its `probe` fails or when it exits before its first key frame, the session falls back to `idb_companion` + `idb video-stream` (JPEG, `codec: "mjpeg"`; a warning logged once). Viewers of the same device, codec and settings share one session, sized by the first viewer's `maxSize` (default 1280, at least 160, at most the settings' `maxSize`); `meta` goes out with the first key frame or JPEG; a late H.264 viewer gets the config and the frames since the last key frame (≤ 8 MiB), a late JPEG viewer the last JPEG; a viewer with > 512 KiB buffered skips frames until the next key frame; simcap is asked for a key frame (`k` on its stdin) when a viewer waits for one and is not congested; ends with the last viewer. Input always goes through idb_companion. Touch → whole `idb ui tap`/`swipe` gestures (one pointer per device), `scroll` → short swipe, keys `home`/`power` → `ui button HOME`/`LOCK`, `enter` `del` `tab` `escape` arrows → `ui key <HID usage>`, `text` → `ui text`; `rotate` and the other keys are ignored |
| GET | `/ui/ios` | — | — | the iOS screen page (fragment `#ticket=…&maxSize=…&udid=…`; bottom bar ○ home, ⏻ lock, ⌨ keyboard; posts `ios-state` / `ios-need-ticket`) |
| GET | `/v1/desktop` | token | — | `DesktopStatus { available, reason, publisher, sources, activeViewers }`; asks the desktop app for fresh sources and thumbnails, waits ≤ 1.5 s, else answers with the cached list |
| GET | `/v1/desktop/sources/:id/thumbnail` | token | — | `image/jpeg` (≤ 512 KiB), 404 when there is none |
| POST | `/v1/desktop/publisher-ticket` | host token | — | `Ticket` for `/v1/desktop/publish`; 403 for a device token or a request that does not come directly from this computer, 429 past 30 a minute |
| GET | `/v1/desktop/audit` | host token | — | `DesktopAuditEntry[]`, the last 500, oldest first |
| WS | `/v1/desktop/view?ticket=&source=&codec=&maxSize=&maxFps=&control=` | ticket | viewer → daemon `DesktopViewerMessage` `input` · `request-control` · `release-control` · `key-frame`; daemon → viewer `DesktopViewServerMessage` `state` · `meta` · `size` · `error` + binary video (as `/v1/android/screen`) | one real screen or window of this computer; query checked before the ticket is used |
| WS | `/v1/desktop/publish?ticket=` | publisher ticket | `DesktopPublisherMessage` + binary up, `DesktopDaemonMessage` down | the desktop app; one at a time, a new one replaces the old (close 4000) |
| GET | `/ui/desktop` | — | — | the remote desktop page (fragment `#ticket=…&source=…&codec=…&maxSize=…&maxFps=…&view=1`); details: [remote-desktop.md](remote-desktop.md) |

Android emulator details (scrcpy session, link protocol, adb tunnel): [app-runs-and-emulator.md](app-runs-and-emulator.md) §2.
iOS Simulator details (simcap and idb sessions, iOS link, reverse Metro tunnel, installs): [ios-simulator-macos.md](ios-simulator-macos.md).

`tesseract-simcap` (macOS helper, source `apps/controller/native/simcap`, `TESSERACT_SIMCAP`): `--version` prints the
bare version (`1.0.0`); `probe --udid <UDID> [--developer-dir <dir>]` prints one JSON line
`{"ok":true,"api":"screen"|"damage","width","height"}` and exits 0, else `{"ok":false,"message"}` and 1;
`stream --udid <UDID> [--bitrate <bps>=6000000] [--fps <max>=60] [--keyint-sec <s>=2] [--max-side <px>=0 (native)]
[--idle-fps <n>=1] [--screen-id <n>] [--developer-dir <dir>]` writes packets to stdout: `u32 BE length`, a flags byte
(`0x80` size: `u32 BE width, u32 BE height` of the encoded frames; `0x01` config: Annex B SPS + PPS; `0x02` key: an
Annex B IDR access unit without SPS/PPS; `0x00` delta: a P-frame access unit), then the payload. It starts with size,
config, key and repeats them after a resolution change; config only when SPS/PPS change. A line `k` on stdin forces a
key frame now; stderr is JSON log lines only. Exit codes: 0 on SIGTERM/SIGINT or stdout closed, 1 setup error (also no
key frame within 10 s), 3 the device is no longer booted.

## 6. Supervision & persistence

### 6.1 State

* `bun:sqlite` database at `$TESSERACT_DATA_DIR/state.db` (WAL) — processes, terminals
  (metadata), builds, artifacts, agent runs and their events, and the inbox (newest 1 000
  items by `updatedAt` kept). Agent runs are kept until deleted through
  `POST /v1/agent/runs/delete`; archiving only sets `archived_at` (migration 3) and hides
  them from the default list. Migration 4 adds the `uploads` table and the run columns
  `mode` and `attachments` (JSON `Upload[]`); older rows read as `null` and `[]`.
  Migration 6 adds `push_devices` (Expo push tokens registered by the phones).
  Migration 7 adds the run columns `input_tokens`, `output_tokens`, `cache_read_tokens` and
  `cache_write_tokens` (`usage` is null when `input_tokens` is null) and drops `cost_usd`.
  Migration 8 adds `settings` (`key`, `value`, `updated_at`), holding `stt.profile`.
  Migration 10 adds `live_activity_tokens` (ActivityKit tokens: `token`, `kind`, `activity_id`, timestamps).
  Migration 11 adds `confidential_projects` (`project_id`, `marked_at`).
  The latest migration adds `discovered_projects` (`project_id`, `path`, `discovered_at`): projects linked by
  `TESSERACT_AUTO_PROJECTS`; `Project.source` is `claude` while the link still points at that `path`, and the row is
  dropped when the project is removed or linked again by hand.
* Confidential projects: a project whose id is a pseudonym (e.g. `morning-cat`, chosen by
  the desktop client) whose real name never reaches the sandbox. It is marked by
  `CreateProject.confidential` or `POST /v1/projects/:id/sync?confidential=1`; nothing in the
  API unmarks it. For such a project `Project.name` is the id, `GitCommit.author` is
  `REDACTED` (`REDACTED` in `@tesseract/protocol`), commit subjects and `GET /v1/projects/:id/git/diff`
  patches go through `redactSecrets` (emails, private keys, `sk-`/`ghp_`/`github_pat_`/`glpat-`/`xox?-`/`AKIA`/`AIza`
  tokens, JWTs and the values of `*key*`/`*secret*`/`*token*`/`*password*`/`*credential*` assignments become
  `REDACTED`), and `POST /v1/artifacts` is refused with 403.
  The confidential Claude setup (`apps/controller/src/services/confidential.ts`), for agent runs, controller `claude`
  terminals and host shell `claude` terminals with `confidential`:
  - `--append-system-prompt confidentialPrompt(id)`: the project is known only by its pseudonym; never reveal or
    write down real project, product, company, client or repository names, people's names, emails or handles, git
    remotes, hosts, URLs, endpoints or secrets in any output (replies, titles, commits, PR text, comments, docs,
    logs, fixtures), writing `REDACTED` instead or asking the user; send nothing to outside services; create no
    claude.ai Projects, Artifacts or Docs and use no connector that publishes; print no secret values.
  - `--strict-mcp-config` (no MCP servers) and `ENABLE_CLAUDEAI_MCP_SERVERS=false` (no claude.ai connectors).
  - A `PreToolUse` hook (`--settings`, merged with the inbox hooks on the host) running
    `tesseract-controller guard --as <id>`: it refuses every `mcp__claude_ai_*` tool, and refuses `WebFetch`,
    `WebSearch`, other `mcp__*` tools and Bash commands that leave the machine (`git commit`/`tag`/`push`, `gh`,
    `curl`, `wget`, `ssh`, `scp`, `rsync`, `npm publish`, …) when their input, with the cwd and `$HOME` paths taken
    out, contains (case-insensitively, 4+ characters) the git top-level folder's name, the `package.json` name and
    scope, a remote URL or its host and path parts, or a name or email of the last 500 commits' authors and
    committers or of `git config user.*` (the pseudonym and generic words such as `github.com` excepted).
  The desktop passes `confidential` for a confidential project's host terminal (by the project's flag or its sync
  link's) and links its host copy with `host workspace add --confidential`.
* Sync back: the baseline manifest of each pushed project in
  `$TESSERACT_DATA_DIR/sync/<projectId>.json` (`{ pushedAt, files: { path: sha256 }, executable: path[], gotAt?, gitHead? }`),
  the baseline content in `$TESSERACT_DATA_DIR/sync/blobs/<projectId>/<sha256>` (`<sha256>.link`: a symlink target;
  0600, written on push, get and ack, unreferenced ones removed on push), sandbox copies of edits a `get --force`
  or a discard overwrote in `$TESSERACT_DATA_DIR/sync/backups/<projectId>/<requestId | discard-<ts>>/`
  (newest 20 per project), `get` staging in `$TESSERACT_DATA_DIR/sync/staging/` (removed after each apply); sync
  requests in the database (newest 500 kept; a request `claimed` for over 10 minutes is failed).
  See [sync-back.md](sync-back.md).
* Deploys: rows in the database, bundles in `$TESSERACT_DATA_DIR/deploys/<id>.tar.gz`, the last
  host heartbeat of deploy targets (dropped after 60 s). A deploy `claimed` with no progress for
  15 minutes goes back to `pending`; one `awaiting_approval` for 30 minutes becomes `rejected`.
  See [server-containers.md](server-containers.md#sandbox-deploys).
* Issues: tables `issues` (`project_id` null for issues without a project, `assignee_name`, `run_with` JSON; unique
  `(IFNULL(project_id, ''), number)`), `issue_comments` and `issue_counters` (`project_id`,
  `last_number`: the per-project sequence, so numbers are never reused; key `''` is the sequence of the
  issues without a project); deleting a
  project deletes its issues, comments and sequence. On startup, issues whose agent run is no longer
  `running` in `agent_runs` get its outcome (a run marked `failed` by the restart moves the issue
  back to `todo`). See [issues.md](issues.md).
* Logs: `$TESSERACT_DATA_DIR/logs/<id>.log` (`<ts> <stream> <seq> <text>` lines), rotated at
  5 MiB (keep 1 rotation), plus an in-memory ring buffer (2 000 lines) per live process/build.
* On startup, rows left live are marked: processes `orphaned`, builds and agent runs
  `failed`, terminals `exited` — the controller never re-runs anything automatically
  (except chats waiting for a usage limit, whose `auto_resume_at` is stored)
  (and does not kill what an earlier crashed controller left running). A clean
  shutdown (SIGTERM) stops everything and records `stopped`/`cancelled`.
* The controller mirrors live state for the in-sandbox agent into
  `/workspace/.agent/RUNTIME.md` (human-readable: running processes, ports, display, builds).

`LIMITS`: ticket 60 s · ping 25 s · stop grace 5 s · log tail 500 (max 2 000) · replay
200 lines · ring 2 000 lines · rotation 5 MiB · scrollback 256 KiB · context file
64 KiB · terminal ≤ 1000×500 · prompt 200 000 chars · command 16 384 chars · status
message 4 000 chars · names 128 chars · request body 1 MiB · upload 20 MiB (body 28 MiB) ·
upload name 255 chars · 10 attachments per run · language hint 16 chars · sync paths 1–5 000 per request (4 096 chars each) · sync host online 60 s · sync claim timeout 10 min · deploy bundle 512 MiB · deploy log 64 KiB · 50 deploys listed · 100 deploy targets · deploy targets TTL 60 s · created container 64 CPUs, 256 MB–256 GiB memory · deploy claim timeout 15 min · deploy approval timeout 30 min · issue title 256 chars · issue description 100 000 chars · issue comment 50 000 chars · 20 labels per issue (48 chars each) · 1 000 issues listed · 500 comments per issue detail.

### 6.2 Process groups

Every child (process, build step, agent run, PTY) is spawned detached, i.e. as the
leader of its own session and process group. Stop/cancel sends SIGTERM (SIGHUP for
terminals) to the group and to every other group of that session, then SIGKILL after
5 s (during controller shutdown: 5 s for processes, 2 s for builds and agent runs,
1 s for terminals, all in parallel within supervisord's 15 s stop window). When a
leader exits on its own, the controller scans `/proc/*/stat` for live
members of its group or session (`cmd &`, `nohup cmd &`, daemons, a shell's
background jobs), stops them the same way, names them in the log (agent runs: a
`system` event), and only then records the final state. Only programs that start
their own session (`setsid`) outlive their leader; long-running work belongs in its
own tracked process.

### 6.3 Untrusted project content

Project files are read defensively: `package.json` must be a regular file ≤ 1 MiB
(opened `O_NONBLOCK`, checked with `fstat`; otherwise treated as `{}`), `.agent` files
likewise with `O_NOFOLLOW`. `git status`/`log` run with `core.fsmonitor=false`,
`log.showSignature=false` and every configured `filter.<driver>` neutralised, so a
repository's own git config never executes code when the controller lists it.

### 6.4 Agent memory layout (`/workspace/.agent/`)

Seeded by the image entrypoint from `/etc/tesseract/agent-templates/` when missing;
never overwritten afterwards. Described normatively in `SPEC.md`.

```text
/workspace/.agent/
├── GLOBAL_CONTEXT.md        environment, tooling, rules, user preferences (agent-maintained)
├── ENVIRONMENT.md           detected tool versions — regenerated by the entrypoint on every start
├── CURRENT_TASK.md          the active focus: which project, goal, status, next step
├── DECISIONS.md             dated architectural decisions
├── COMMANDS.md              verified build/run/test commands worth remembering
├── SESSION_LOG.md           short dated log of sessions and notable failures
├── RUNTIME.md               written by the controller — read-only for the agent
├── projects/
│   ├── _template/           PROJECT_STATE.md, CURRENT_TASK.md, TEST_STATE.md to copy
│   └── <projectId>/
│       ├── PROJECT_STATE.md purpose, stack, commands, known issues, next actions
│       ├── CURRENT_TASK.md  project-level task state
│       └── TEST_STATE.md    last test/build results
├── logs/                    agent scratch logs (rotated)
│   └── supervisor/          supervisord and program logs (supervisord-owned)
└── controller/              controller-owned (0700): state.db, token, logs/ — never read, edit or print
```

## 7. Controller CLI (same binary)

```
tesseract-controller [serve]                       # default when no args
tesseract-controller pair [--json]                 # pairing deep link + ANSI QR code; --json → { link, url, name }
tesseract-controller status [--json]               # SandboxStatus from the local API (VNC password shown as ***)
tesseract-controller emit --status <s> --message <m> [--project p] [--stage s] [--platform p]
tesseract-controller token [--rotate]              # print the token, or write a new one (restart required)
tesseract-controller api <METHOD> <PATH> [JSON|-]  # call the local API; the agent's only way to use it
tesseract-controller share <file> [--project p] [--name n] [--note t] [--json]  # POST /v1/artifacts; prints "shared <name> (<size>, <project>) as <id>"
tesseract-controller hook                          # Claude Code hook: stdin JSON → POST /v1/hooks/claude; silent, always exit 0
tesseract-controller guard [--as <pseudonym>]      # PreToolUse hook of a confidential project's Claude (§6.1): exit 2 + reason on stderr to refuse, else 0
tesseract-controller deploy targets [--json]       # GET /v1/deploys/targets: the host and the server containers it accepts deploys for
tesseract-controller deploy <container> [--dir <path>] [--app <name>] [--port <n>] [--hostname <host>] [--create [--cpus <n>] [--memory <MB>]] [--no-wait] [--json]  # POST /v1/deploys, then wait
tesseract-controller deploy ls | status <id> | cancel <id> [--json]   # GET /v1/deploys, GET /v1/deploys/:id, POST /v1/deploys/:id/cancel
tesseract-controller issue list [--project <id>|none] [--status <s>] [--assignee me|claude|person] [--json]   # GET /v1/issues
tesseract-controller issue show [<id>] [--json]   # GET /v1/issues/:id
tesseract-controller issue create --title <t> [--project <id>|none] [--description <d>] [--status <s>] [--priority <p>] [--assignee me|claude|person] [--assignee-name <n>] [--label <l>]... [--json]   # POST /v1/issues
tesseract-controller issue update [<id>] [--title <t>] [--description <d>] [--status <s>] [--priority <p>] [--assignee me|claude|person|none] [--assignee-name <n>] [--project <id>|none] [--label <l>]... [--json]   # PATCH /v1/issues/:id
tesseract-controller issue comment [<id>] <text | -> [--json]   # POST /v1/issues/:id/comments as `claude`
tesseract-controller run targets [--project <id>] [--json]   # GET /v1/projects/:id/run-targets (project defaults to the cwd's /workspace/projects/<id>)
tesseract-controller run <target> [--project <id>] [--port <n>] [--no-wait] [--json]   # POST /v1/projects/:id/app-runs, then poll GET /v1/app-runs/:id until it leaves `starting`; exit 1 when unavailable or it ends failed/stopped/exited
tesseract-controller run list [--project <id>] [--json] | run stop <app_…>   # GET /v1/app-runs[?projectId=<id>], DELETE /v1/app-runs/:id
tesseract-controller tesseract --get [--force] [--json]  # IN THE SANDBOX, also as `tesseract --get` (/usr/local/bin/tesseract, not the host CLI §7.1); in /workspace/projects/<id>/…: queue a `get` and print a git pull style summary (sync-back.md §6); exit 0 / 1 / 2 conflicts / 130 interrupted
tesseract-controller host serve [--bind <ipv4>] [--port <n>]  # ON THE HOST: host shell daemon (§5.7)
tesseract-controller host pair [--json]            # tesseract://host link + QR with the host token; --json: { link, url, name, localUrl? }
tesseract-controller host token [--rotate]         # print, or replace, the host token (phones pair again)
tesseract-controller --version | --help
```

`host …` never reads the sandbox configuration; the repo's `bun run host <cmd>` runs it
from a checkout on the host. Exit code 2 for bad arguments or a refused bind.

The CLI reads the token from `TESSERACT_TOKEN`/`TESSERACT_TOKEN_FILE` and talks to
`http://127.0.0.1:$TESSERACT_PORT` (the bind address unless it is a wildcard).
`api`: `METHOD` ∈ `GET|POST|DELETE`, `PATH` must start with and stay under `/v1/`,
body as argument or `-` for stdin; 2xx JSON is pretty-printed to stdout (non-JSON
bytes only when stdout is not a terminal); the token and `display.vnc.password` are
printed as `***`. Exit codes (`api`, `emit`): 0 ok, 1 request failed / non-2xx
(error body on stderr), 2 bad arguments (nothing sent).
`share` resolves the file against the current directory and sends `agentRunId`/`sessionId` from
`TESSERACT_AGENT_RUN_ID`/`CLAUDE_CODE_SESSION_ID` when set; exit codes as for `api`.
`hook` adds `tesseract_terminal_id`/`tesseract_agent_run_id` from `TESSERACT_TERMINAL_ID`/`TESSERACT_AGENT_RUN_ID`
(set by the controller for terminals and agent runs), gives up after 1.5 s and never prints
or fails, so a controller outage never blocks Claude.
`deploy <container>` sends `--dir` (default: the current directory) as an absolute path; the controller,
not the CLI, archives it (§5.2), so the directory must be inside `/workspace` and hold a compose file
or a `Dockerfile`. `--hostname` requires `--port` and adds a Cloudflare route to the container.
`--create` asks the host to create the container if it does not exist (its user always approves that;
while waiting the CLI prints "waiting for approval to create container <name> in the Tesseract desktop
app"); `--cpus` and `--memory` (MB) need `--create` and set the new container's limits. Without
`--create`, a name the host did not report is a 400 that suggests `--create`; `deploy targets` with no
containers suggests it too. By
default it waits for a final status, printing progress, and exits 0 only on `deployed` (printing the
URLs); `failed`, `rejected` and `cancelled` exit non-zero with the error. `--no-wait` prints the queued
deploy and returns.
`issue …` `<id>` (`iss_…`) defaults to `TESSERACT_ISSUE_ID`, which the controller sets on agent runs it starts
for an issue; `issue comment` always posts as `claude` (text `-` reads stdin); `issue create` defaults
`--project` to the project of the current directory, then to the project of `TESSERACT_ISSUE_ID`, else
no project (`--project none` forces no project; on `update` it moves the issue);
`--label` replaces the labels on `update`. Exit codes as for `api`.

### 7.1 Host `tesseract` CLI

`apps/electron/cli`, compiled with `bun build --compile` (`bun run --cwd apps/electron cli:build`) to
`dist-cli/<linux|mac|win>-<x64|arm64>/tesseract[.exe]` and shipped in the installers as `resources/bin/tesseract`
next to `tesseract-controller` (§12.5). `dist-cli/mac-*` also holds `tesseract-simcap` (§5.7), compiled by `cli:build`
with `xcrun swiftc` only on a macOS host (a warning and no file elsewhere, or with `--no-simcap`); a mac dist requires it
in both arch dirs. It shares `src/core` with the app, so both read the same `config.json`,
sandbox env file and Android SDK. Every command takes `--json`, `--verbose`, `--help`.

The CLI reads the same optional features as the app (§12: `TESSERACT_FEATURES`, else the `features` key of
`config.json`). Without the sandbox feature, help lists neither `sandbox`, `containers`, `vm`, `domains`, `android`,
`sync` nor `--pull`, `--revert`, `--sync-status`, `--get` and the `--device`/`--confidential`/`--dry-run`/`--force`
options (they still run when called by name), `status` reports only the setup, connection and config file (no Docker
probe; `docker`, `stack`, `services`, `android` are `null` in `--json`), and `doctor` without arguments checks only
`tailnet`. `add` and `--sync` still open the folder, and say that it is not needed: folders you chat in with Claude
Code show up by themselves.

```
tesseract status [--json]                                # config, setup progress, connection; with the sandbox feature also Docker, stack, Android
tesseract cli [dir] [--project NAME] [--session ID] [--device NAME] [--provider ID] [--model MODEL] [--effort EFFORT] [--mode MODE] [--theme THEME] [--pick] [--diff] [--no-alt-screen]
tesseract open [overview|agents|projects|files|terminals|display|containers|domains]   # start or focus the app (else tesseract://<page>)
tesseract add [path] [--name <name>] [--qr]              # open a folder as a direct access project (default: the cwd), print the pairing link
tesseract doctor [docker|image|kvm|sdk|tailnet]... [--json]   # Docker, sandbox image, hardware acceleration, Android SDK; tailnet only when named (without the sandbox feature: tailnet only)
tesseract sandbox status|up|down [--volumes]|restart [service]|logs [--tail N] [--follow]
tesseract sandbox build [--with android,flutter,mono,whisper|all|none] [--pull | --existing] [--verbose]
tesseract sandbox pair [--no-qr]
tesseract android images [--refresh] [--all]
tesseract android install <api|package>... [--accept-licenses] [--sdk PATH]
tesseract android [avd] [list]                           # bare `android` / `android avd` list the AVDs
tesseract android avd create [name] [--image API|package] [--device pixel_5|pixel_8|medium_phone|pixel_tablet]
                    [--storage GB] [--ram MB] [--cores N] [--default]   # storage 2–64 GB, default 6
tesseract android avd start [name] [--detach] [--headless] [--gpu MODE] | delete <name>
tesseract containers [ls] | create <name> [--cpus N] [--memory MB] | start|stop|restart|logs|ssh <name> | rm <name> --yes
tesseract containers build [--verbose] | doctor | tailscale-key [--tags …] [--clear] < key   # server containers (ADR 0011)
tesseract containers auto-deploy <name> on|off            # "Allow sandbox deploys" for one container (`autoDeploy`, default off; ADR 0013)
tesseract vm status|setup|start|stop                    # macOS only: the `tesseract` Colima VM with Sysbox (ADR 0012); elsewhere exits 64
tesseract domains [ls] | add <hostname> <container> <port> [--https] | rm <hostname|id> | zones | sync | login < token | logout
tesseract pair [--no-qr]                                 # pairing link + QR for the phone
tesseract sync [push] [--device NAME [--confidential]] | pull [--device NAME] [--dry-run] [--force] | revert [--force] | status [--device NAME]
tesseract config path | list | get [key] [--reveal] | set <key> <value> [--force] | unset <key>   # all 26 app settings + CLI prefs + controller keys (`geminiModel`, `geminiApiKey`, `sttProfile`, `defaultAccount`, `defaultProvider`, `defaultModel`, `defaultEffort`)
tesseract config providers [list|default <id> [model] [effort]|enable <id>|disable <id>|refresh [id]]
tesseract config accounts [list|default <id>|limits|auth] | stt [status|profile <p>|model <m|default>|key [KEY]] | tts [status|install <id>|delete <id>] | machines [list|use <name|url>|add <link>]
tesseract version | help [command]
tesseract --cli [dir] [options]                          # same as `tesseract cli`: interactive chat TUI, project/folder picker, split/unified diff view, image/PDF attachments (Ctrl+V, or a pasted or dropped path; sent as `attachmentIds`), themes (default: the terminal's own background and colors, `cliTerminalTheme`; incl. optional nvim-palette.lua / Everforest Hard), Vim mode, and settings
tesseract --sync [--device NAME [--confidential]] | --pull [--device NAME] [--dry-run] [--force] | --revert [--force] | --sync-status [--device NAME]   # GTK-compatible flags
tesseract --gemini-key=KEY | --gemini-model=NAME         # save the Gemini key or model for voice notes on the sandbox (PUT /v1/stt)
tesseract --unsafe-repo [--name <name>] [--qr]           # same as `tesseract add` for the cwd
```

The desktop app starts `host workspace serve` detached at launch, linked projects or not (log
`<desktop user data>/logs/host-workspace.log`; not on Windows, in fixtures or with `TESSERACT_DISABLE_DISCOVERY=1`),
checks it every 30 s, and links every synced project's host copy as the sandbox project's id
(`host workspace add <hostPath> --id <projectId> [--confidential] --json`, which links under that id, or `-2`, `-3`, … while the id links another existing folder, skips projects the user removed (`skipped: "removed"`) unless `--restore`, and with `--confidential`, sent for a confidential sync link, marks the linked project confidential in the host workspace's database) at launch and on every change of
the sync-back links. It runs with `TESSERACT_CLAUDE_ACCOUNTS=auto` when `TESSERACT_HOST_CLAUDE_ACCOUNTS` is empty or `auto` (the controller
keeps finding the signed-in `~/.claude-<n>` itself), else the sandbox's existing listed dirs as `name=/abs/path`. An
**idle** controller is restarted (`host workspace stop`, which SIGTERMs the pid in
`<data dir>/serve.pid`) when it lists other account ids than an explicit list gives, does not know `GET /v1/host/folders`, or listens on loopback
while Tailscale is up (looked for every 5 minutes); a busy one is left alone. When the login service of `tesseract server
install` is enabled (systemd user unit `tesseract-direct.service`, LaunchAgent `dev.tesseract.direct`), the app and the
CLI neither start nor stop the controller, only wait for it; one the app started before is stopped once idle. A change of
the Tesseract Network URLs moves a controller whose recorded bind or public URL differs, when it is idle, else on a later
check. `serve` is launched only after 3 failed health checks and when `pair --json` reports no `running` one; its exit
code 3 (already running) is not an error: the pairing is read again and the running one used. `add --id` may return
another id or `skipped: "removed"`; `--restore` is passed only when the user opens the project, never by the sync. A project page's **This computer → Claude** on a sandbox opens a Claude chat on the host project.

`add` (and `--unsafe-repo`) runs `tesseract-controller host workspace add <path> --json` (a symlink in the host workspace; the
same repository keeps its id, another one with the same name gets `-2`, `-3`, …), reads `host workspace pair --json`,
and starts `host workspace serve` detached when `GET /v1/health` does not answer. The controller command is resolved
like the host shell daemon's (§4.3). The phone pairs the host workspace once; on its projects
the apps hide the display, the emulator and sync-back for them. Claude, processes and terminals run as the host
user directly in the repository: nothing isolates them.
A link added by another process (`add`, `--sync`, `--unsafe-repo`) is published as `project.updated` by the running
controller, which watches its projects directory, so connected apps list the project at once.

`--sync` (and `sync push`) **without `--device`** copies nothing: it links the cwd into this computer's direct access
like `add` (a folder already linked for sync back keeps its project id: `add <cwd> --id <projectId> --restore`),
starts the controller when needed and prints its URL; `--confidential` there is a usage error (64). **With
`--device NAME`** it pushes the cwd as before (`POST /v1/projects/:id/sync`) to that device: a saved machine
(`machines` in the config file) whose name matches case-insensitively, else whose URL or host matches; `sandbox`,
when no machine has that name, is the Docker-discovered local sandbox. The direct machine is refused (run without
`--device`), as is a machine whose token is sealed in the keychain. The link records the device (`device` in
`links.json`); a later `--sync` without `--device` is still direct, while `--pull`, `--sync-status` and the
revert's baseline restore go to the recorded device unless `--device` names another. The desktop binary forwards
`--device NAME` / `--device=NAME` with the sync flags.
`--get` on the host only prints that it runs inside the sandbox, where `tesseract` is the controller wrapper (`tesseract-controller tesseract --get`, §7).
On macOS `containers create` without `--memory` uses 1024 MB (other platforms: no limit).
`containers auto-deploy` only stores the policy in `containers.json`; the desktop app's `DeployService` runs the deploys
(sandbox deploys, [server-containers.md](server-containers.md#sandbox-deploys)) and reads it for every claimed deploy.
`config get` prints the token as `…` unless `--reveal`. The packaged app forwards the sync flags to the
bundled CLI (`Tesseract --sync` = `tesseract --sync`). Exit codes: 0 ok, 1 failure, 2 sync conflict,
64 bad arguments, 130 interrupted.

### 7.2 Headless server (`tesseract server`, macOS and Linux)

Runs direct access (ADR 0015) and the host shell daemon, optionally the sandbox stack, on a machine without the
desktop app (e.g. a Mac on the tailnet). Runbook: `docs/runbooks/mac-server.md`.

```
tesseract server install [--no-host-shell] [--ios] [--host-https-port 8443] [--direct-https-port 8444] [--force] [--dry-run]
                         [--sandbox [--mode tailscale|host-tailscale|local] [--hostname <name>] [--tailnet-domain <x.ts.net>]
                         [--authkey <key>] [--with <components>] [--image <ref>] [--build] [--claude-token <tok>] [--reset-tailscale]]
tesseract server uninstall [--volumes] [--force]
tesseract server status
tesseract server pair                                    # direct access, sandbox and host shell pairing links + QR codes
```

`install` sets up two login services behind `tailscale serve`: direct access (`tesseract-controller host workspace serve
--bind <ip>`, HTTPS `--direct-https-port` → `:7702`) and the host shell (HTTPS `--host-https-port` → `:7701`). It refuses
while the running direct controller has Claude runs, builds, processes or terminals (or its state can't be read), unless
`--force`. The sandbox needs `--sandbox` or any sandbox option; an installed one is never removed, and left as it is
without them. The service is recorded and enabled before the previous controller is stopped, and a service an install skips
keeps its record. `uninstall` removes both services, also without a record, and refuses while direct access is busy unless
`--force`. With the sandbox, `install` writes the sandbox env file (§12.4: macOS `~/Library/Application Support/Tesseract/sandbox/.env`,
Linux `~/.config/Tesseract/sandbox/.env`), pulls `--image` or builds (`--build`, `--with`), runs `compose up`,
installs the host shell service and runs `tailscale serve --bg --https=<host-https-port> http://<tailscale ip>:7701` (`http://127.0.0.1:7701` on macOS),
then prints the pairing. On macOS, `--ios` sets `TESSERACT_IOS=1` for the service, and `TESSERACT_IOS`, `TESSERACT_XCRUN`,
`TESSERACT_IDB`, `TESSERACT_IDB_COMPANION`, `TESSERACT_FFMPEG` and `TESSERACT_SIMCAP` from the environment are copied
into the LaunchAgent plist. `--authkey`, `--tailnet-domain` and `--claude-token` fall back to `TS_AUTHKEY`,
`TS_TAILNET_DOMAIN` and `CLAUDE_CODE_OAUTH_TOKEN` (passed to the sandbox, because Claude Code on macOS keeps its
login in the keychain, which the sandbox can't read). The stack restarts with Docker (`restart: unless-stopped`).

| Service | macOS | Linux |
|---|---|---|
| Direct access unit | LaunchAgent `~/Library/LaunchAgents/dev.tesseract.direct.plist` (`RunAtLoad`, `KeepAlive`) | systemd user unit `tesseract-direct.service` |
| Host shell unit | LaunchAgent `~/Library/LaunchAgents/dev.tesseract.host-shell.plist` (`RunAtLoad`, `KeepAlive`) | systemd user unit `tesseract-host-shell.service` (`loginctl enable-linger` to run without a login) |
| Command | `tesseract-controller host serve --bind <tailscale ip>` | same |
| Logs | `~/Library/Logs/Tesseract/` | `journalctl --user -u tesseract-host-shell` |

Installing on the server itself: `./setup-server.sh [--sandbox [--hostname NAME] [--with LIST] [--rebuild]] [--yes]` from a repo checkout (builds the binaries for that machine, installs them into `~/.tesseract`, prompts for missing secrets, prints root-only steps such as `pmset` for the user to run, then runs `tesseract server install`, with `--sandbox --mode tailscale` when the sandbox is asked for; see docs/runbooks/mac-server.md). On a Mac it also installs `~/.tesseract/bin/tesseract-simcap` when `cli:build` compiled it (a warning otherwise; the iOS screen then uses idb). On a fresh Mac, `./setup-mac.sh [--skip-server] [--skip-app] [--keep-sleep] [setup-server options]` asks for the admin password once, applies `pmset`, installs Homebrew, node and Tailscale (OrbStack only with `--sandbox` or a sandbox option), runs `./setup-server.sh`, then builds the universal dmg (`electron:dist`) and installs `/Applications/Tesseract.app`.

Deploying from the Linux dev box: `infra/scripts/deploy-mac <ssh-host> [--arch auto|arm64|x64] [--skip-build]
[-- <install args>]` (`bun run deploy:mac`) builds `tesseract` + `tesseract-controller` for `mac-arm64`/`mac-x64`
(`uname -m` on the Mac) and the sandbox context (`bundle:sandbox`), copies them to `~/.tesseract/bin/` and
`~/.tesseract/sandbox/` and runs `TESSERACT_SANDBOX_CONTEXT=~/.tesseract/sandbox ~/.tesseract/bin/tesseract server install`.
It builds the CLI with `--no-simcap` and instead rsyncs `apps/controller/native/simcap` to `~/.tesseract/src/simcap` and
compiles `~/.tesseract/bin/tesseract-simcap` on the Mac with `xcrun swiftc` (a warning without swiftc or on a failed
build, which also removes the old binary).
`TS_AUTHKEY`, `TS_TAILNET_DOMAIN` and `CLAUDE_CODE_OAUTH_TOKEN` from its environment reach the Mac over ssh stdin
(a 0600 `~/.tesseract/secrets.env` removed before the install runs), never on a command line.

## 8. Sandbox image

Multi-stage `infra/docker/sandbox/Dockerfile`, build context = repo root.

| Stage | Adds |
|---|---|
| `bun`, `jdk` | helper aliases for `oven/bun:${BUN_VERSION}` and `${JDK_IMAGE}` |
| `controller-build` | `bun install --frozen-lockfile --filter @tesseract/controller` → `bun build --compile` (host arch) |
| `base` | `${DEBIAN_IMAGE}`, tini, supervisor, sudo, coreutils + util-linux (`nice`, `ionice` for the STT profiles), git, git-lfs, curl, jq, ripgrep, fd, build-essential, python3/pip/venv/pipx, Docker CLI + compose/buildx (no daemon), Node `${NODE_MAJOR}` from nodejs.org (SHASUMS256-checked) + corepack, bun, locales, fonts, `dev` user |
| `desktop` | TigerVNC (`Xvnc`, `vncpasswd`), openbox, xterm, x11-apps (`xwd`), x11-utils, x11-xserver-utils, xdotool, imagemagick, ffmpeg, dbus-x11, chromium, Electron runtime libs, Flutter Linux desktop deps (`clang cmake ninja-build pkg-config libgtk-3-dev liblzma-dev libstdc++-14-dev`), wmctrl |
| `electron` | wine (`wine`, `wine64`, `wine32:i386`, `/usr/local/bin/wine64` symlink), osslsigncode, fakeroot, dpkg-dev, rpm, mono-complete if `WITH_MONO=true` |
| `android-sdk` | side stage: JDK copy, Android cmdline-tools (sha256-pinned), platform-tools, `platforms;${ANDROID_PLATFORM}`, `build-tools;${ANDROID_BUILD_TOOLS}`; empty dirs if `WITH_ANDROID=false` |
| `android` | JDK → `/opt/java/openjdk`, SDK → `/opt/android-sdk` (owned by `dev`), `/etc/profile.d/tesseract.sh` |
| `flutter` | with `WITH_FLUTTER=true`, the Flutter SDK cloned at tag `${FLUTTER_VERSION}` into `/opt/flutter` (owned by `dev`, on `PATH`), `flutter config --no-analytics --android-sdk /opt/android-sdk`, `flutter precache --web --linux` |
| `whisper` | side stage: with `WITH_WHISPER=true`, whisper.cpp `v${WHISPER_CPP_VERSION}` built statically (`${WHISPER_CMAKE_ARGS}`, default `-DGGML_NATIVE=ON`) → `/opt/whisper/bin/whisper-cli`, and `ggml-<m>.bin` for each `m` in `${WHISPER_MODELS}` from huggingface.co/ggerganov/whisper.cpp with the symlink `/opt/whisper/models/ggml-model.bin` to the first; empty `/opt/whisper` otherwise |
| `sandbox` (final, default) | Claude Code (`npm i -g @anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}`), `/opt/whisper`, rootfs, `SPEC.md` → `/etc/tesseract/SPEC.md`, controller binary |

Build args: `DEBIAN_IMAGE` (`debian:trixie-slim`), `BUN_VERSION` (`1.4.2`), `JDK_IMAGE`
(`eclipse-temurin:17-jdk`), `DEV_UID`/`DEV_GID` (`1000`), `ENABLE_SUDO` (`true`),
`NODE_MAJOR` (`24`), `NODE_VERSION` (empty = newest `24.x`), `WITH_MONO` (`true`),
`WITH_ANDROID` (`true`), `ANDROID_CMDLINE_TOOLS_BUILD`/`_SHA256`, `ANDROID_PLATFORM`
(`android-36`), `ANDROID_BUILD_TOOLS` (`36.0.0`), `CLAUDE_CODE_VERSION` (`latest`),
`WITH_FLUTTER` (`true`), `FLUTTER_VERSION` (`3.47.5`),
`WITH_WHISPER` (`true`), `WHISPER_CPP_VERSION` (`1.7.6`), `WHISPER_MODELS` (`base small`),
`WHISPER_CMAKE_ARGS` (`-DGGML_NATIVE=ON`), `TESSERACT_IMAGE_VERSION` (`0.1.0`).

Claude Code hooks: `/etc/claude-code/managed-settings.json` (the Linux managed-settings path,
applied to every session, interactive or `claude -p`) runs `/usr/local/bin/tesseract-controller hook`
(timeout 5 s) on `Notification`, `Stop`, `StopFailure` and `UserPromptSubmit`.
The host runtime (direct access) has no managed settings, so the controller passes the same hooks to the Claude Code
it starts (agent runs and Claude terminals) with `--settings`, the command prefixed with the `TESSERACT_WORKSPACE`,
`TESSERACT_HOST`, `TESSERACT_PORT` and `TESSERACT_TOKEN_FILE` of that controller.
The desktop app shows a native notification for each such unread item (same kinds and dedupe as pushes) while its window is not focused.
`/etc/claude-code/CLAUDE.md` (managed memory) tells Claude to run `tesseract-controller share <file> --note …`
for finished deliverables (APK/AAB, installers, zips, reports, exported media), not intermediate files.
`/etc/claude-code/.claude/skills/send-file/` is a managed skill, `/send-file [latest|apk|aab|android|windows|linux|build|md|<path or name>] [-- note]`
(interactive or `claude -p`, so also from a phone chat): it picks the file (the chat's last deliverable, the newest
of a kind via its `find-files` helper, or a named file), refuses secrets, and runs `tesseract-controller share`.
The managed memory also tells Claude how to publish an app to one of the user's server containers with
`tesseract-controller deploy` (never Docker against the host), and `/etc/claude-code/.claude/skills/deploy/`
is a managed skill, `/deploy [<container>] [<dir>] [--create] [--port <n>] [--hostname <host>]`: it lists the targets
first, deploys with `--create <name>` when no container fits or the user wants a new one (telling the user the desktop
app will ask to approve creating it), checks the directory (compose file or `Dockerfile`; multi-service apps in one
`compose.yml` with named volumes, the web service publishing the port passed with `--port`; app listening on
`0.0.0.0`), uses `--hostname` only for a public URL the user asked for (the desktop host handles Cloudflare; the agent
never asks for a tunnel token or runs `cloudflared`), keeps secrets out of the bundle (a `.env` next to `compose.yml`
is shipped but never printed), runs the deploy and reports the URLs, or that the user must approve it.

Rootfs helpers (`/usr/local/bin`): `tesseract-entrypoint`, `tesseract-xvnc`, `tesseract-wait-x`,
`tesseract-controller-run`, `tesseract-wine-init`, `tesseract-screenshot`, `tesseract-doctor`.

Entrypoint (`/usr/local/bin/tesseract-entrypoint`, run by tini as root): drops empty
`TESSERACT_*`/`ANTHROPIC_*`/`CLAUDE_*`/`DOCKER_*` vars, fixes volume ownership, creates
workspace dirs (never following symlinks planted in the volumes), seeds
`/workspace/.agent/` templates if missing (never touching the bind-mounted
`/home/dev/.claude`; SPEC.md is baked into `/etc/claude-code/CLAUDE.md` at build time), writes the VNC password files and
`/run/tesseract/controller.env`, clears stale X locks, regenerates `ENVIRONMENT.md` (tool
probes run as `dev`), unsets `TESSERACT_TOKEN`/`TESSERACT_VNC_PASSWORD`, then execs
supervisord (any arguments replace it). supervisord drops to `dev` itself
(`user=dev`); programs: `xvnc` (`tesseract-xvnc`), `openbox` (`tesseract-wait-x dbus-run-session
-- openbox-session`), `controller` (`tesseract-controller-run` loads `controller.env`, then
`tesseract-controller serve`), `wine-init` (oneshot `wineboot -u` when the prefix is missing).
`HEALTHCHECK` = `curl -fsS http://127.0.0.1:7700/v1/health`.

## 9. Compose modes

`infra/scripts/sandbox` selects **overlay files** (not compose profiles) and passes the
resolved settings to compose. It reads `infra/compose/.env`, or only the file given by
`--env-file <path>`.

| Mode | Files | Reachability |
|---|---|---|
| `tailscale` (default) | `compose.yml` + `compose.tailscale.yml` | sandbox joins the tailscale sidecar's netns; `tailscale serve` → `https://<TESSERACT_HOSTNAME>.<TS_TAILNET_DOMAIN>` (443 → 7700) and TCP 5901; no host ports. Refuses to start without `TS_TAILNET_DOMAIN`, or without `TS_AUTHKEY` on first start |
| `tesseract-net` | `compose.yml` + `compose.tesseract-net.yml` | sandbox joins the tailscale sidecar's netns; the sidecar logs in to Headscale (`TS_EXTRA_ARGS=--login-server=${TESSERACT_LOGIN_SERVER} ${TS_EXTRA_ARGS}`), no serve; `TESSERACT_PUBLIC_URL=http://<TESSERACT_HOSTNAME>.<TESSERACT_NET_DOMAIN>:7700`, VNC on 5901; only the controller port is published, on `127.0.0.1:${TESSERACT_CONTROLLER_HOST_PORT}`, for the desktop app ([ADR 0014](../adr/0014-embedded-tailnet-and-tesseract-accounts.md)). Refuses to start without `TESSERACT_LOGIN_SERVER`, or without `TS_AUTHKEY` (a `sandbox` device key) on first start |
| `host-tailscale` | `compose.yml` + `compose.local.yml`, `TESSERACT_BIND_ADDR` = host tailnet IPv4 | ports bound only on that address |
| `local` | `compose.yml` + `compose.local.yml`, `TESSERACT_BIND_ADDR=127.0.0.1` | loopback only, for development/e2e tests |
| `+tailscale-api` | tailscale/tesseract-net: add `compose.tailscale-api-sidecar.yml`; host-tailscale/local: add `compose.tailscale-api.yml` | opt-in (`--tailscale-api`, `TESSERACT_TAILSCALE_LOCALAPI=1`) for `GET /v1/identity`. Sidecar: `TS_SOCKET=/var/run/tailscale/tailscaled.sock` on volume `<prefix>-tailscale-run`, mounted read-only at `/run/tailscale` in the sandbox. Host: `TESSERACT_TAILSCALE_HOST_SOCKET_DIR` bind-mounted read-only at `/run/tailscale`. Root in the sandbox can then reconfigure that tailscaled ([security model](security-model.md#tailscale-localapi-opt-in)) |
| `+host-android` | add `compose.host-android-sdk.yml` (`TESSERACT_HOST_ANDROID_SDK`) and/or `compose.host-gradle-cache.yml` (`TESSERACT_HOST_GRADLE_CACHE`) | opt-in, any mode: the host's Android SDK and Gradle dependency cache, read-only, so builds do not download NDK, CMake, platforms and dependencies again ([security model](security-model.md#host-android-sdk-and-gradle-cache-opt-in)) |
| `+dind` | add `compose.dind.yml` | privileged `docker:dind` sidecar sharing `<prefix>-workspace`; sandbox gets `DOCKER_HOST=tcp://docker:2376` + TLS certs (opt-in, [ADR 0006](../adr/0006-optional-docker-in-docker.md)) |

Stacks run side by side when each has its own `TESSERACT_COMPOSE_PROJECT` (and thereby
volumes) plus its own host ports or `TESSERACT_HOSTNAME`.

Hardening defaults: sandbox without `privileged`, no host bind mounts except the
read-only serve config (and, with `--tailscale-api` outside tailscale mode, the read-only host
tailscale socket directory, and with `TESSERACT_HOST_ANDROID_SDK`/`TESSERACT_HOST_GRADLE_CACHE` the read-only
host Android SDK and Gradle cache), `cap_drop: [ALL]` + minimal `cap_add` (CHOWN, DAC_OVERRIDE,
FOWNER, SETUID, SETGID, KILL, AUDIT_WRITE), `shm_size: 2g`, `pids_limit`, CPU/memory
limits from `.env`, explicit `environment` lists (no `env_file`), json-file logs
10 MB × 3. Tailscale sidecar: userspace mode (no `/dev/net/tun`, no `NET_ADMIN`),
`no-new-privileges`, `TS_AUTH_ONCE=true`.

## 10. Mobile app integration

* Feature module `apps/mobile/src/features/sandbox/` (`api/`, `components/`, `hooks/`,
  `store/`, `types/`, `utils/`) consumes `@tesseract/client`.
* The phone pairs with the desktop app's direct access host workspace controller (`runtime: "host"`) over
  Tailscale. Chats are Claude Code sessions from `GET /v1/sessions`, listed on their own and grouped by project
  (`Project.framework` shown as a badge when present; a session with `projectId: null` groups by its `cwd` folder,
  else **Other**). There is no sync or link step.
* Feature flag `EXPO_PUBLIC_TESSERACT_FEATURES` (comma list, build time). `sandbox` is off by default and hides
  sandbox-only UI: `sandbox/display`, sync and sync-back, the linked emulator and sandbox setup copy in onboarding.
  It is treated as on while the active machine reports `runtime: "sandbox"`, so existing sandbox pairings keep working.
* Stores: paired sandboxes (id, name, base URL, active id) in zustand persisted to
  `expo-sqlite/kv-store` (web: `localStorage`); tokens in `expo-secure-store`
  (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`; web: `localStorage`, development only); live link
  state and issues (`unauthorized`, `incompatible`) in a connection store.
* Server state: `@tanstack/react-query` (`QueryClientProvider` in the root layout) +
  one events WebSocket per active sandbox that invalidates (on `hello`) and patches queries.
  Log and run streams reconnect with fresh tickets and give up after 5 drops that never opened.
* Onboarding: the root layout keeps the splash until fonts load and the sandbox store hydrates.
  `Stack.Protected` shows `(tabs)` and `sandbox/*` only while at least one sandbox is paired,
  otherwise `(onboarding)` (`/welcome` pager, then `/setup` with **Scan pairing code**). `pair`
  stays outside the guards. Pairing lands on the Agents tab; removing the last sandbox returns
  to onboarding.
* Screens (expo-router): the **Agents tab** is the sandbox hub; routes
  `pair` (QR scan via expo-camera pairs at once; `tesseract://pair` deep links pre-fill and
  need a tap; manual entry; when signed in, "Your computers" on top connects one without a code),
  `sandbox/projects/new` (create or clone, follows the clone's log),
  `sandbox/projects/[id]`, `sandbox/builds/[id]`, `sandbox/agent/[id]` (Claude run stream),
  `sandbox/terminal/[id]` (xterm page in WebView), `sandbox/display` (noVNC in WebView,
  loaded only while `display.available && display.vnc.available`).
* WebViews load `<baseUrl>/ui/terminal#ticket=…&session=<id>` and
  `<baseUrl>/ui/vnc#ticket=…&password=…` (web platform: `<iframe>`), bridge per §5.6.
* A 401/403 or a protocol mismatch shows a notice with **Pair again**.
* **Host shell** (§5.7): routes `host` (pair by scanning `tesseract-controller host pair` or the
  `tesseract://host` deep link; lists host terminals) and `host/terminal/[id]`
  (the same xterm WebView). A host is paired per sandbox: the host store (`tesseract.host`,
  v2) maps sandbox id → host, and each host token is kept in `expo-secure-store` like sandbox
  tokens (`tesseract.host.<sandboxId>.token`; v1's single host and `tesseract.host.token`
  move to the sandbox active at migration, else the first one). The host shell, host emulator
  and stream screens always use the active sandbox's host; removing a sandbox forgets its host.
  Every host call sends that token; a 401 shows **Pair again**, or **Update the host** when the
  daemon is from before the PIN was removed.
* **App runs** ([app-runs-and-emulator.md](app-runs-and-emulator.md) §3): the project screen's
  **Run** lists `RunTargetInfo`s and active `AppRun`s (live via `app.updated`) with Logs, Stop,
  actions and **Open** per viewer (`url` in-app WebView, `deeplink` → `Linking.openURL`,
  `display` → the display screen, `android` → the host emulator screen). The host screen adds
  **Android emulator**: AVD picker, Start/Stop, a **Screen sharing** card (device picker over
  `devices`, **Open screen** → `host/android?serial=…` = `<host>/ui/android#ticket=…&serial=…` on a
  full-bleed stage with a floating bar: rotate, full screen, reconnect; full screen hides the bar
  and status bar behind a small exit button, Android back leaves it) and **Link sandbox** (`POST /v1/android/link` with the active sandbox's URL and token).
* The **Profile tab** reads the paired sandbox: Tailscale identity from `GET /v1/identity`
  (viewer, else owner, else the sandbox name; tailnet pill; a notice when the controller does not
  expose it), counts from `/v1/status`, and an activity feed merged from builds, Claude runs and
  processes. The **Projects tab** lists `/v1/projects` with live status from processes, builds and
  runs, plus a **Running** section of active processes, builds and Claude runs.
  Home and Tasks keep their placeholder content.

## 11. Tests

| Command | Scope |
|---|---|
| `bun run typecheck`, `bun run test` | every workspace: protocol, client, controller (bun test), mobile (jest) |
| `bun run test:infra [--quick\|--coverage]` | bats suites in `infra/tests` (containers `tesseract-test-*`, images `tesseract/infra-test:*`) |
| `bun run e2e [--no-build\|--keep\|--web\|--electron\|--electron-only]` | `infra/e2e`: builds `tesseract/sandbox:e2e`, starts project `tesseract-e2e` (volumes `tesseract-e2e-*`) in local mode on `127.0.0.1:17700/15901`, runs `bun test ./infra/e2e`, removes the stack |
| `bun run --cwd apps/electron test` (part of `bun run test`) | `@tesseract/electron` vitest: node project (`tests/`, `src/{core,shared,main}`, `cli/`, `scripts/`; temp dirs `tesseract-test-*`) and happy-dom project (`src/renderer`); no display, no Docker |
| `bun run electron:e2e` | `apps/electron/e2e`: Playwright `_electron` specs (shell, preferences, onboarding, CLI, packaging, visual snapshots, live controller); headless on Linux, isolated profiles under `$TMPDIR/tesseract-test-*`; Docker resources `tesseract-test-*`; live tests only with `TESSERACT_E2E_URL`/`TESSERACT_E2E_TOKEN`, which `bun run e2e --electron[-only]` sets for its `tesseract-e2e` stack |
| `bun run electron:smoke` | the built Linux AppImage/deb: packaged files, sandbox context vs its `manifest.json`, update feed, `tesseract --version`, deb postinst and desktop entry, one headless render of the wizard |

The e2e suite is not a workspace: typecheck it with `bunx tsc -p infra/e2e/tsconfig.json`.
Runbook: [e2e-testing.md](../runbooks/e2e-testing.md).

## 12. Desktop app (`apps/electron`, package `@tesseract/electron`)

The Tesseract desktop app for Linux, macOS and Windows. It is the Electron rebuild of the GTK app in
`apps/desktop` (same app id `dev.tesseract.Desktop`, same `config.json`, same pages, matched pixel for pixel
against `docs/electron/reference/`). By default it is a client and manager for **this computer**: it runs the
direct access host workspace controller (ADR 0015) bound to the Tailscale address, shows the local Claude Code chats
and accounts (projects come from the chats by themselves, ADR 0018), the host shell and terminals, speech-to-text, and
pairs phones over Tailscale. It talks to the controller with `@tesseract/client` like the phone.
Specs and the code conventions: [docs/electron/](../electron/README.md).

**Optional features** (`src/shared/features.ts`). `sandbox` (default **off**) brings back everything container- or
VM-based: Docker, the macOS Tesseract VM (Colima), the sandbox stack, image and build, server containers, domains, the
display, the Android emulator, sync-back, the master host, the sandbox tailnet, Docker discovery and the sandbox
autostart. It is on when `TESSERACT_FEATURES` (a comma list; `all` = every feature) names it, or when the `features`
key of `config.json` does (Settings › About › Advanced › Sandbox and containers, or `tesseract config set features
sandbox`); neither can turn a feature off. The main process resolves the flags once after loading the settings
(`src/main/services/features.ts`), so a change applies on the next launch (Settings offers **Restart**); the renderer
gets them in `RuntimeInfo.features` (`app:runtime` and the preload's runtime argument; `?features=sandbox` in the
URL for fixtures and the gallery). With the flag off the app never probes Docker, never offers to install Docker,
Colima, a VM, the image, the Android SDK, containers, domains or Cloudflare, and the code for them stays in place,
only unreachable from the UI, the tray, menus and deep links. The rest of §12 describes both; "sandbox feature"
marks what needs the flag.

### 12.1 Processes and windows

| Part | What |
|---|---|
| Main (`src/main`, ESM) | windows, tray, menu, deep links, updater, IPC handlers (`tesseract:<service>:<method>`, events `tesseract:<service>:event:<event>`); spawns `tesseract-controller host serve` / `host workspace serve`, and with the sandbox feature `docker` and the Android emulator; proxies the renderer's HTTP through `net.fetch`. Without the sandbox feature the background work (`lifecycle.start`) of the `docker`, `sandbox`, `containers`, `android`, `syncback` and `masterHost` services, the sandbox autostart and Docker discovery never start; their handlers stay registered |
| Core (`src/core`, Node only) | docker, sandbox, android, connection, host, syncback, claude, config, paths; shared with the `tesseract` CLI (§7.1), never imports `electron` |
| Preload (`src/preload`, CJS, sandboxed) | the typed IPC bridge |
| Renderer (`src/renderer`, React 19, hash router) | the shell, pages, Settings, setup wizard; dev server `http://127.0.0.1:4545` |

Main window 1240×800 (min 360×480), setup wizard 880×620 (min 760×560); both frameless (macOS traffic
lights, drawn window controls on Linux/Windows). Single instance; a second launch forwards its arguments.

### 12.2 Setup wizard

Opens instead of the main window until `onboarding.completedAt` is set, unless a connection or machine other than
direct access is already configured (file or env).

Without the sandbox feature the wizard is `welcome` → `account` (optional: sign in with Tailscale) → `claude` → `pair`
(optional) → `finish`. It runs no Docker discovery and reads no Docker or Android state; `welcome` says that nothing
isolates Claude and that chats and projects show up by themselves, and has neither **Add a sandbox** nor **Connect to
an existing Tesseract**; `finish` sums up this computer, Claude Code and the phone. A saved step the flags hide (an
earlier sandbox setup) resumes at `welcome`; `tesseract://onboarding/<hidden step>` opens the wizard at its saved step.

With the sandbox feature: before opening it, the app runs Docker discovery ([onboarding spec](../electron/spec/onboarding.md) §3.4, 2.5 s
timeout; off with `TESSERACT_DISABLE_DISCOVERY=1`): a sandbox whose controller answers `/v1/health` is saved as a
machine (the connection only when there is none) and onboarding is marked complete (`docker`/`sandbox`/`build` done, the rest skipped), so the main
window opens instead. `welcome` also offers **Connect to an existing Tesseract**: a pairing link or URL + token
for a sandbox on another computer, checked with `/v1/health` and an authenticated `/v1/status`, then saved; onboarding is
marked complete (everything but `welcome` skipped) and `sandboxAutostart` turned off, so no Docker is needed
([onboarding spec](../electron/spec/onboarding.md) §4.1). Default steps: `welcome` → `account` (optional) → `claude` → `android` (optional) → `pair`
(optional) → `finish`, no Docker. `welcome` states that nothing isolates Claude. **Add a sandbox**, or opening `docker` /
`sandbox` from Settings, adds both: `welcome` → `docker` → `claude` → `sandbox` (the id `build` is an alias) → ….
`pair` shows direct access unless the wizard built a sandbox.

| Step | Does |
|---|---|
| `account` | sign in with Tailscale (or a configured Tesseract account), so the phone signed in with the same account finds this computer |
| `docker` (sandbox feature) | checks the CLI, daemon, Compose, buildx and resources; Podman is reported as unsupported. Install options: macOS Tesseract VM (`colima`, recommended: the `tesseract` Colima VM with Sysbox through Homebrew, ADR 0012; no licence) or Docker Desktop; Windows Docker Desktop (machine or user) or WSL; Linux Docker Engine (convenience script through `pkexec`), Docker Desktop for Linux, `docker`/`kvm` group membership; always a manual path. Starts a stopped engine |
| `claude` | reads the host's `~/.claude` and `~/.claude-<n>` login state (never secrets); can create the dir |
| `sandbox` (sandbox feature) | stack choices (mode `local`/`tailscale`/`host-tailscale`, Tailscale key and tailnet, components `android`/`flutter`/`mono`/`whisper` = the Dockerfile's `WITH_*` args, Whisper models, CPUs, memory, ports, project, image, dind), writes `<userData>/sandbox/.env` (0600), then builds the image from the bundled context with `docker buildx build --progress=rawjson` (or pulls `sandboxImageRef`, or reuses an existing image), runs compose `up`, waits for `/v1/health`, pairs with `tesseract-controller pair --json` |
| `android` (sandbox feature) | its own SDK manager: Google's `repository2-3.xml` and `sys-img2-3.xml`, downloads `emulator`, `platform-tools` and one `system-images;android-<api>;google_apis;<abi>` with sha1 checks and license acceptance, unzips into the SDK root, writes the AVD (`<name>.ini` + `config.ini` with the device profile `pixel_5`/`pixel_8`/`medium_phone`/`pixel_tablet` → `hw.device.*`, `hw.lcd.*`, `skin.name`, and internal storage 2–64 GB, default 6 → `disk.dataPartition.size`); checks KVM (Linux x64, `x86_64` images), WHPX (Windows x64) or HVF (macOS, `arm64-v8a` on Apple silicon) with `emulator -accel-check`; Linux and Windows on arm64 are unsupported, and only Linux can link the emulator to the sandbox. The host shell daemon uses this SDK for the host emulator ([app-runs-and-emulator.md](app-runs-and-emulator.md) §2) |
| `pair` | QR code and link for the host workspace controller (direct access) on its Tailscale address, or the sandbox the wizard built; signed in with Tailscale, the phone with the same login claims it without the code |
| `finish` | summary; with a sandbox, "start the sandbox with Tesseract" (`sandboxAutostart`, default on): at every launch, also `--hidden`, `compose up -d` for a Tesseract-created stack only (its own env file, matching project, `builtAt` set); skipped when off or already running; Docker unreachable → one notification |

Contract details: [docs/electron/spec/onboarding.md](../electron/spec/onboarding.md).

### 12.3 Routes, deep links, launch flags

| What | Values |
|---|---|
| Pages (`#/<page>`) | `overview`, `agents`, `projects`, `files`, `terminals`, `processes`, `shell`; with the sandbox feature also `display`, `containers` (`#/containers/<name>`), `domains`, `emulator` |
| Settings (`?preferences=<section>`) | `connection`, `account`, `appearance`, `claude`, `host-shell`, `stt`, `about`; with the sandbox feature also `containers`, `sandbox`, `android` |
| Wizard (`#/onboarding/<step>`) | as §12.2 |
| Deep links | `tesseract://<page>[?params]`, `tesseract://preferences|settings[/<section>]`, `tesseract://onboarding|setup[/<step>]`, `tesseract://new-conversation`, `pair`, `pair-host`, `refresh`, `rediscover` (sandbox feature), `about`; registered only in packaged builds. A link to a page, section, step or command the flags hide only shows the app (a hidden step opens the wizard at its saved step) |
| Launch flags | `--hidden`, `--page <id>`, `--quit` (ask the running instance to quit), `--debug`; `--sync`, `--pull`, `--revert`, `--sync-status`, `--get` run the CLI (§7.1) and exit |

**Overview** without the sandbox feature is **This computer**: the host controller (status, its address, Tailscale
sign-in) with **Pair a phone**, the paired phones (`GET /v1/auth/devices` of the active controller), the Claude Code
accounts of this computer, recent chats grouped by project (with `Project.framework` when the controller reports one)
and the resources. With the feature it is the sandbox overview (resources, history, display, toolchain). The sidebar
lists no containers, the Pair dialog has no master host tab, a project has no sync-back tab, display or emulator
button, and empty states say that chats and projects show up by themselves instead of asking to sync or add them.

### 12.4 Files

| What | Linux | macOS | Windows |
|---|---|---|---|
| `config.json` (`TESSERACT_DESKTOP_CONFIG`; shared with the GTK app and the CLI) | `$XDG_CONFIG_HOME/tesseract-desktop/config.json` (`~/.config/…`) | `<userData>/config.json` | `<userData>/config.json` |
| `userData` (`TESSERACT_USER_DATA`) | `~/.config/Tesseract` | `~/Library/Application Support/Tesseract` | `%APPDATA%\Tesseract` |
| Sandbox env file | `<userData>/sandbox/.env` (0600) | same | same |
| Docker installer downloads | `<userData>/downloads/` | same | same |
| Android catalog cache | `<userData>/android/cache/` | same | same |
| Window state | `<userData>/window-state.json` | same | same |
| Android SDK (default, `androidSdkRoot` overrides) | `~/.local/share/tesseract/android-sdk` | `~/Library/Application Support/Tesseract/android-sdk` | `%LOCALAPPDATA%\Tesseract\android-sdk` |
| AVDs | `$ANDROID_AVD_HOME`, else `$ANDROID_USER_HOME/avd`, else `~/.android/avd` | same | same |
| State (`TESSERACT_STATE_DIR`): sync-back links, snapshots, locks | `~/.local/state/tesseract` | `~/.local/state/tesseract` | `%LOCALAPPDATA%\Tesseract\state` |
| Cache (`metrics.json`) | `~/.cache/tesseract-desktop` | `~/Library/Caches/Tesseract` | `%LOCALAPPDATA%\Tesseract\cache` |

`config.json` keys: the GTK ones (`url` (legacy `apiUrl`), `token`, `name`, `pairingUrl`, `appearance`, `zoom`,
`sidebarWidth`, `host_shell_autostart`) plus `features` (comma list of optional features, §12), `onboarding` (`{ version, step, statuses, completedAt }`),
`sandboxStack`, `sandboxImageRef`, `sandboxAutostart`, `androidSdkRoot`, `androidAvd`, `directAdopted` (true once direct
access was saved, so it takes over from the local sandbox at most once) and `directNotice` (URL of the local sandbox it
took over from; dropped when the notice is dismissed or another machine becomes active). Writes are serialized
read-modify-write, keep unknown keys and are atomic with mode 0600. On macOS and Windows, at the default config
path, the token is stored encrypted with Electron `safeStorage` as `tokenSealed`; on Linux it stays plain so the
GTK app and the CLI can read it.

The flat `url`/`token`/`name`/`pairingUrl` keys are the active machine. `machines` lists every saved machine
(`[{ url, name?, pairingUrl?, local?, direct?, token | tokenSealed }]`, keyed by `url`); saving or adding a connection
upserts it there, and switching copies an entry back into the flat keys. `name` is the local display name and wins
over the controller's `sandboxId` in the UI. `local: true` marks this computer's own sandbox (found by Docker
discovery or on a loopback URL) and `direct: true` (always with `local`) the direct access controller, whose entry follows
its bind address and token; removing it only drops its token so it stays listed. One Tesseract is active at a
time; the app's host shell features follow it (this computer's daemon for the local one, the `masterHosts` link
for a remote one). Details: [docs/electron/spec/services-data.md](../electron/spec/services-data.md) §3.4.

`masterHosts` maps a sandbox `url` to the host shell of the machine running it
(`{ "<sandbox url>": { url, name?, token | tokenSealed } }`, sealed under the same rule as `token`). It is set from
a pasted `tesseract://host?…` link (Pair a Device → Master host, or the machine's host link when adding or editing
a saved Tesseract) and the entry is dropped when that sandbox is removed or forgotten. Existing entries need no
migration: the key is still the sandbox URL.

### 12.5 Packaging and CLI install

`bun run electron:dist [-- --platform linux|mac|win] [--dir] [--publish never|always|onTag] [--update-url <url>]
[--channel <name>] [--smoke]` runs `electron-vite build`, `cli:build` (`tesseract` + `tesseract-controller` per target),
`bundle:sandbox` (git-tracked sandbox build context without `apps/controller/native/` + `manifest.json` + `build-weights.json` into
`build/sandbox-context/`) and electron-builder. Artifacts go to `apps/electron/dist/`
(`Tesseract-<version>-<arch>.<ext>`).

| OS | Installer | `tesseract` on PATH |
|---|---|---|
| macOS | universal `dmg` + `zip` (hardened runtime; Developer ID signed when `CSC_LINK`/`CSC_NAME` is set, ad-hoc signed otherwise; notarized when the `APPLE_*` variables are set) | Settings › About "Install tesseract command": admin prompt, symlink `/usr/local/bin/tesseract` (only from `/Applications`) |
| Windows | per-user one-click NSIS `exe` (x64) | the installer adds `$INSTDIR\resources\bin` to the user `Path` and removes it on uninstall |
| Linux | `AppImage` and `deb` (x64) | deb: app in `/opt/Tesseract`, postinst links `/usr/bin/tesseract` (only when free or already ours); AppImage: Settings › About copies it to `~/.local/share/tesseract/bin/tesseract` and links `~/.local/bin/tesseract`; on install and every AppImage launch the app writes `~/.local/share/tesseract/app.json` `{appPath, sandboxDir}` and syncs the bundled context to `~/.local/share/tesseract/sandbox` (marker `.bundle-hash`) |
| Headless server (macOS/Linux, no app, §7.2) | `./setup-server.sh` on the server (repo checkout), or `infra/scripts/deploy-mac` from the dev box | `~/.tesseract/bin/{tesseract,tesseract-controller}` (+ `tesseract-simcap` on macOS when built; add `~/.tesseract/bin` to `PATH`); sandbox context in `~/.tesseract/sandbox` (found next to `bin/`; `TESSERACT_SANDBOX_CONTEXT` overrides) |

`extraResources`: `resources/bin/{tesseract,tesseract-controller}` (+ `tesseract-simcap` on macOS), `resources/sandbox/` (the build context the
wizard and `tesseract sandbox build` use), icons and font licenses. Updates: electron-updater against the generic
feed in `electron-builder.yml` (first check 60 s after start, then every 6 h; `TESSERACT_DISABLE_UPDATES` turns it off).

## 13. Tesseract Network and accounts ([ADR 0014](../adr/0014-embedded-tailnet-and-tesseract-accounts.md))

A second network next to the Tailscale modes: self-hosted Headscale as control server, a
Tesseract account service that issues device keys, and an embedded `tsnet` node in the
phone and desktop app, so neither needs the Tailscale app.

- **Account service:** package `@tesseract/account` (`apps/account`), binary `tesseract-account`, image from `infra/docker/account/Dockerfile`, default port 7800 (`ACCOUNT_DEFAULT_PORT`). Routes `ACCOUNT_ROUTES`, schemas in `packages/protocol/src/schemas/account.ts`, route table in ADR 0014 §2.
- **Env:** `ACCOUNT_PORT` (7800), `ACCOUNT_HOST` (0.0.0.0), `ACCOUNT_DATA_DIR` (./data; SQLite `account.sqlite`), `ACCOUNT_HEADSCALE_URL` (required), `ACCOUNT_HEADSCALE_API_KEY` (required), `ACCOUNT_LOGIN_SERVER` (required, public Headscale URL), `ACCOUNT_NET_DOMAIN` (tesseract.internal), `ACCOUNT_APPLE_AUDIENCES` (comma-separated; empty disables Apple), `ACCOUNT_APPLE_JWKS_URL` (https://appleid.apple.com/auth/keys), `ACCOUNT_DEMO_EMAIL`/`ACCOUNT_DEMO_PASSWORD` (App Review account, seeded on start), `ACCOUNT_TRUST_PROXY` (`1` = rate-limit by the last X-Forwarded-For entry), `ACCOUNT_SIGNING_KEY` (Ed25519 PKCS8, PEM or base64; unset → generated once into `ACCOUNT_DATA_DIR/signing-key.pem`, 0600; `kid` = first 16 hex chars of SHA-256 of the raw public key), `ACCOUNT_PUBLIC_URL` (optional; the `iss` of claim assertions, else `DEFAULT_ACCOUNT_URL` with a startup warning; must equal the controllers' `TESSERACT_ACCOUNT_URL`). The demo account may not set a password (403 `forbidden`). `infra/headscale` derives `ACCOUNT_HOST`, `HEADSCALE_HOST`, `TESSERACT_LOGIN_SERVER` and `ACCOUNT_PUBLIC_URL` from `TESSERACT_DOMAIN` + `ACCOUNT_SUBDOMAIN` (`account`) / `NET_SUBDOMAIN` (`net`); its `bootstrap` stores a generated `ACCOUNT_SIGNING_KEY` in `.env` as single-line base64 DER.
- **Error codes:** `invalid_request` 400/413, `unauthorized` 401, `invalid_credentials` 401, `invalid_apple_token` 401, `forbidden` 403 (assertion for a node of another account, a kind that does not fit the service, or a demo account targeting a non-sandbox node), `not_found` 404, `email_taken` 409, `rate_limited` 429 (+Retry-After), `tailnet_unavailable` 502, `internal` 500. Rate limits (per IP, in memory): sign-in and Apple sign-in 10/min, sign-up 5/min; per account: device assertions and device keys 30/hour.
- **Zero-setup routes ([ADR 0016](../adr/0016-zero-setup-tesseract-network.md)):** `GET /v1/keys` (`ACCOUNT_ROUTES.keys`, no auth) → `AccountKeys`; `POST /v1/devices/assertion` (`deviceAssertion`, bearer) `DeviceAssertionRequest { deviceId, service, clientName }` → `DeviceAssertion { assertion, expiresAt }` (compact JWS, `typ: "tesseract-claim+jwt"`, 120 s); `POST /v1/me/password` (`password`, bearer) `SetPassword { currentPassword?, newPassword }` → 204, revokes the account's other sessions (`currentPassword` required only when the account has a password; wrong one → 401 `invalid_credentials`). Assertion helpers (`signClaimAssertion`, `verifyClaimAssertion`, `createClaimAssertionPayload`, `importClaimSigningKey`, `generateClaimSigningKey`, `accountKeyFromPublicKey`, `kidForPublicKey`) live in `packages/protocol/src/claim.ts`.
- **Account URL:** `DEFAULT_ACCOUNT_URL` (`https://account.tesseract.invalid`, a placeholder until the hosted domain exists) in `@tesseract/protocol`. Resolution: user override (desktop Preferences) → build/env (`TESSERACT_ACCOUNT_URL` for the desktop, `EXPO_PUBLIC_ACCOUNT_URL` for the phone) → default (`resolveAccountUrl`). `isPlaceholderAccountUrl` (host ends in `.invalid`) → the UI says the account service is not configured in this build.
- **Headscale stack:** `infra/headscale/` (compose project `tesseract-net`), `headscale/headscale:0.29.7` on 127.0.0.1:8080, STUN UDP 3478, embedded DERP at `/derp`, optional Caddy (profile `tls`) which blocks `/api/*` publicly. `.env`: `TESSERACT_LOGIN_SERVER`, `TESSERACT_NET_DOMAIN`, `HEADSCALE_VERSION`, `HEADSCALE_BIND_ADDR`, `ACCOUNT_BIND_ADDR`, `HEADSCALE_HOST`/`ACCOUNT_HOST`/`ACME_EMAIL`. Runbook: [tesseract-network.md](../runbooks/tesseract-network.md).
- **Mapping:** one Headscale user `u-<accountId>` per account (accountId = 24 lowercase hex). Device keys are user-owned, untagged, single-use, 1 h; nodes never expire. Policy `autogroup:member -> autogroup:self:*`.
- **Sign in with Tailscale ([ADR 0017](../adr/0017-sign-in-with-tailscale.md)):** the default Tesseract Network. The embedded node uses Tailscale's hosted control plane (`TAILNET_DEFAULT_CONTROL_URL = ""`, i.e. `TAILSCALE_CONTROL_URL`) with no auth key: status `needs_login` carries `authUrl`, opened in the browser. Same Tailscale identity on phone and desktop = same tailnet. Controllers auto-pair same-owner devices (`POST /v1/auth/claim` tailnet mode); the phone finds them by probing `CLAIM_SERVICE_PORTS` (7700/7701/7702) on same-owner peers with `GET /v1/health`. Headscale + account service (below) stay as an optional self-hosted mode, shown only when a non-placeholder account URL is configured.
- **Embedded node:** `native/tailnet` (Go module `tesseract/native/tailnet`, `tailscale.com` tsnet), API in ADR 0014 §3 and ADR 0017 §1 (`Login`, `WhoIs`, Taildrop). CLI `tesseract-tailnet up --state-dir D [--login-server URL] [--auth-key K] [--hostname H] [--serve P=ADDR ...] [--whois-socket PATH] [--taildrop-dir DIR]`; stdin commands `login`, `logout`. Builds: `native/tailnet/scripts/build-android.sh` → `apps/mobile/modules/tesseract-tailnet/android/libs/tailnet.aar`, `build-ios.sh` (macOS) → `apps/mobile/modules/tesseract-tailnet/ios/Tailnet.xcframework`, `build-desktop.sh` → `apps/electron/resources/bin/<linux|mac|win>-<x64|arm64>/tesseract-tailnet[.exe]`. Outputs are not committed. `TESSERACT_TAILNET_VERBOSE=1` enables backend logs; log uploads are disabled.
- **Phone:** Expo module `TesseractTailnet` (`apps/mobile/modules/tesseract-tailnet`), feature `apps/mobile/src/features/tailnet` (tailnet URLs, i.e. MagicDNS suffix or `100.64.0.0/10`, are rewritten to `http://127.0.0.1:<forward>` by `tailnetTransport` in the sandbox and host clients), accounts in `apps/mobile/src/features/account` (routes `/sign-in`, `/sign-up`, `/settings/account`), service URL `EXPO_PUBLIC_ACCOUNT_URL`.

