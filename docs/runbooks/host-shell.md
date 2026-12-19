# Host shell

A PIN-protected terminal on the **host** machine (not the sandbox), reachable from the
phone over Tailscale. It is opt-in: nothing runs until you start it. Contract:
[blueprint §4.3 and §5.7](../architecture/00-blueprint.md); threat model:
[security model → Host shell](../architecture/security-model.md#host-shell-opt-in).

## Requirements

- The host is on your tailnet (`tailscale ip -4` prints an address).
- Bun on the host and a checkout of this repository (`bun install` done).
- The phone is on the same tailnet with the Tesseract app.

Every command below runs **on the host**, from the repository root.

On a headless Mac (or Linux) server without a checkout, `tesseract server install` sets this up as a
service instead (LaunchAgent / systemd user unit): see [mac-server.md](mac-server.md).

## Set up

```bash
bun run host pin       # asks for a 6-12 digit PIN twice, without echo
bun run host serve     # listens on <tailscale ip -4>:7701 until Ctrl-C
bun run host pair      # in another terminal: QR code + tesseract://host link
```

In the app open **Host shell**, scan the QR code (or open the link on the phone), then
enter the PIN. The app keeps the host token in the secure store; the PIN is asked again
whenever the 15-minute session has expired or you tapped **Lock**.

Non-interactive PIN (e.g. from a password manager): `printf '%s' "$PIN" | bun run host pin --stdin`.

Options: `--bind <ipv4>` / `TESSERACT_HOST_SHELL_BIND` (loopback or a `100.64.0.0/10`
address only), `--port <n>` / `TESSERACT_HOST_SHELL_PORT` (default `7701`),
`TESSERACT_HOST_SHELL_PUBLIC_URL` (e.g. `http://my-pc.tail1234.ts.net:7701` for the pairing
link), `TESSERACT_HOST_SHELL_DIR` (state directory, default `~/.config/tesseract/host-shell`).

## Android emulator

The daemon also drives an Android emulator on the host (KVM) and streams its screen to
the app (**Host → Android emulator**); contract in
[app-runs-and-emulator.md §2](../architecture/app-runs-and-emulator.md#2-android-emulator-on-the-host).
It needs the Android SDK emulator, `adb`, `scrcpy` (for `scrcpy-server`) and, for phones
that can't decode H.264, `ffmpeg` on the host; `GET /v1/android` reports what is missing. Stopping the daemon leaves the emulator
running; the next daemon adopts it.

By default the emulator runs **network-isolated** (`TESSERACT_EMULATOR_ISOLATION=netns`): in its
own user + network namespace, where the guest can reach only public internet addresses
through a filtering proxy in the daemon, never the host's loopback (your adb server, this
daemon, local dev servers), your LAN or your tailnet. That needs `unshare` (util-linux), `ip`
(iproute2) and unprivileged user namespaces (`unshare --user --map-root-user --net true`
must work as your user; most distributions allow it). Its adb serial on the host is
`127.0.0.1:<port>` (a bridge the daemon `adb connect`s to your adb server), not
`emulator-5554`.

| Variable | Default |
|---|---|
| `TESSERACT_ANDROID_SDK_ROOT` | `~/.local/share/tesseract/android-sdk` if it has `emulator/emulator`, else `$ANDROID_SDK_ROOT`, else `$ANDROID_HOME` |
| `TESSERACT_ADB` | `adb` on `PATH` (talks to your normal adb server on 5037) |
| `TESSERACT_SCRCPY_SERVER` | `/usr/share/scrcpy/scrcpy-server`, else `/usr/local/share/scrcpy/scrcpy-server` |
| `TESSERACT_SCRCPY_VERSION` | parsed from `scrcpy --version`; must equal the jar's version |
| `TESSERACT_FFMPEG` | `ffmpeg` on `PATH` |
| `TESSERACT_EMULATOR_PORT` | `5554` (even, 5554-5682; adbd = +1) |
| `TESSERACT_EMULATOR_GPU` | `host` if a `/dev/dri/renderD*` node is usable, else `swiftshader_indirect` |
| `TESSERACT_EMULATOR_ISOLATION` | `netns`; `none` runs it on the host network (see the warning below) |
| `TESSERACT_EMULATOR_ALLOW_NETS` | — ; comma-separated CIDRs the guest may reach anyway, e.g. `192.168.1.20/32` for a backend on your LAN |
| `TESSERACT_EMULATOR_ADB_PORT` | a free port, reused after daemon restarts |

Its runtime files (sockets, pids, `emulator.log`) are in
`$XDG_RUNTIME_DIR/tesseract/emulator-<port>/` (0700). The daemon logs every refused guest
connection as `emulator egress denied host=… port=…`.

`TESSERACT_EMULATOR_ISOLATION=none` is only for hosts without user namespaces: then the guest
(root for anyone with adb access, i.e. the linked sandbox) reaches `10.0.2.2` = your
`127.0.0.1`, including your unauthenticated adb server and everything on your LAN and tailnet.
An emulator you start yourself (`emulator -avd …`, serial `emulator-5554`) is adopted and can
be viewed, but with isolation on it is **not** linked to the sandbox ("Emulator is not
isolated; start it from the app"): stop it and start it from the app.

### Screen sharing and stream settings

The phone can view any device `adb devices` lists on the host, not only the daemon's
emulator: a Genymotion VM (it registers with adb as `192.168.56.x:5555`; set Genymotion's
*ADB → Use custom Android SDK tools* to the same SDK so both share one adb server), a phone
on USB, or one connected with `adb connect <ip>:<port>` / wireless debugging. adb stays on the
host; only the scrcpy video and input travel over the tailnet to the phone. Only the
daemon's own (isolated) emulator can be linked to the sandbox.

By default the daemon forwards scrcpy's H.264 untouched and the phone decodes it (WebCodecs),
which needs far less bandwidth than the JPEG fallback that ffmpeg makes for phones that can't.
Tune it in the desktop app (**Settings → Android streaming**), from the CLI, or with
`PUT /v1/android/stream`:

```sh
tesseract-controller host stream                       # settings and adb devices
echo '{"bitRate":4000000,"maxFps":30}' | tesseract-controller host stream --stdin
echo '{"device":"192.168.56.101:5555"}' | tesseract-controller host stream --stdin
```

| Setting | Default | |
|---|---|---|
| `encoding` | `h264` | `mjpeg` always sends JPEG (needs ffmpeg) |
| `bitRate` | `8000000` | bps; lower it when `tailscale status` shows the phone `relay` instead of `direct` |
| `maxFps` | `60` | |
| `maxSize` | `null` | caps the longest side; `null` follows the phone's screen |
| `keyFrameInterval` | `2` | seconds; a phone that falls behind waits for the next key frame |
| `jpegQuality` | `5` | ffmpeg `-q:v`, 2 (best) to 31 |
| `device` | `null` | adb serial the phone opens by default; `null` is the daemon's emulator |

Saved settings reach screens that are already open: the daemon watches `state.json`, so
within a moment each phone switches to a new session with the new settings without
reconnecting. On the phone, the corners button in the screen's bar goes full screen
(the small button in the corner, or Android's back, leaves it).

On a Mac with iOS support on (`TESSERACT_IOS=1`), the iOS Simulator screen has the same
settings without `device` (`GET`/`PUT /v1/ios/stream`, stored as `iosStream`; defaults
`bitRate` `6000000` and `jpegQuality` `7`, the rest as above). Change them on the phone (the
iOS Simulator card on the Host screen → stream settings) or in the desktop app's emulator panel
(**Stream**, also there for Android). A change moves open iOS screens to a new session without
reconnecting (`state.json` is not watched for iOS, so edit it only with the daemon stopped).
H.264 needs the `tesseract-simcap` helper next to the daemon, on `PATH`, in `~/.tesseract/bin` or at
`TESSERACT_SIMCAP`; without it the screen falls back to idb + ffmpeg JPEGs and the daemon logs
`ios screen streams through idb (tesseract-simcap unavailable)`.

**Link sandbox** in the app stores the sandbox URL and token in `state.json` (`androidLink`)
and the daemon dials the sandbox's `/v1/android/link`, so builds in the sandbox can use the
emulator through `adb` (serial `127.0.0.1:15555` there). The host token + PIN therefore also
give control of the linked sandbox.

## Flutter Linux apps on the host display

The daemon can run a Flutter Linux app **on the host itself** (no sandbox) and stream its window to the
phone or desktop app. Linux hosts only.

Needs on the host: `flutter` on PATH (with the Linux desktop toolchain), a project linked into the host
workspace (`tesseract-controller host workspace add`), and either TigerVNC (`Xvnc`, plus `vncpasswd` for
a password) or `Xvfb` with `x11vnc`. `openbox` is started on the display when installed.

The daemon starts a private virtual display (`:77`, or the next free number) on first use. Its VNC server
listens on **127.0.0.1 only**, with a random per-run password; the daemon's WebSocket bridge is the only
way in, and the display stops with the daemon.

| Route (host token or unlocked session) | |
|---|---|
| `GET /v1/host/display` | `{ available, width, height, vnc: { available }, reason, password, webPath: "/ui/vnc" }`; `reason` says what to install |
| `POST /v1/host/app-runs` | `{ target: "flutter-linux", cwd?, projectId?, dir?, dartDefines?, args? }` → `201` run. `cwd` must be inside a linked project (symlinks resolved); or give `projectId` (+ `dir` for a monorepo package). `409` when that app already runs, `503` without Flutter or a display |
| `GET /v1/host/app-runs`, `GET /v1/host/app-runs/:id` | runs (`starting` → `ready` on `app.started`, `viewer: { kind: "display" }`; `failed` carries the tail of stderr) |
| `DELETE /v1/host/app-runs/:id[?signal=SIGKILL]` | stops the whole process group |
| `GET /v1/host/app-runs/:id/logs[?after=<seq>]` | `{ lines: [{ seq, stream: "stdout"\|"stderr"\|"system", text }], next }`: the last 1000 output lines, secret-looking define values masked. Poll again with `after=<next>` |
| `POST /v1/host/app-runs/:id/actions` | `{ action: "reload"\|"restart" }` → run. Hot reload or full restart through the Flutter machine protocol (`app.restart`); `409` unless the run is `ready`, `502` when Flutter fails or does not answer. A ready run lists `actions: ["reload","restart"]` |
| `POST /v1/auth/ticket`, then WS `/v1/host/display/vnc?ticket=` | binary RFB bridge (`/v1/display/vnc` is an alias so the stock noVNC page works) |
| `GET /ui/vnc#ticket=…&password=…` | the noVNC page, served by the daemon |

Example, equal to `flutter run -d linux --dart-define=API_BASE_URL=http://localhost:8000/api/v1` in the project:

```bash
curl -H "Authorization: Bearer $SESSION" -H 'Content-Type: application/json' \
  -d '{"target":"flutter-linux","projectId":"my-app","dartDefines":{"API_BASE_URL":"http://localhost:8000/api/v1"}}' \
  http://<host>:7701/v1/host/app-runs
```

Here `localhost` is the host itself. Defines are passed as argv (never through a shell) and logged with
secret-looking values (`KEY`, `TOKEN`, `SECRET`, `PASSWORD`) masked. Reload and restart are not available yet.

## Run it as a user service (systemd)

`~/.config/systemd/user/tesseract-host-shell.service`:

```ini
[Unit]
Description=Tesseract host shell
After=network-online.target tailscaled.service
Wants=network-online.target

[Service]
WorkingDirectory=%h/path/to/tesseract-mobile
ExecStart=/usr/bin/env bun apps/controller/src/index.ts host serve
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
```

```bash
systemctl --user daemon-reload
systemctl --user enable --now tesseract-host-shell
journalctl --user -u tesseract-host-shell -f    # wrong PINs and lockouts are logged with the peer address
loginctl enable-linger "$USER"               # optional: keep it running while logged out
```

`ExecStart` needs the absolute path to `bun` if it is not on the service's `PATH`
(e.g. `%h/.bun/bin/bun`). The shell it opens is `$SHELL -l` as this user, in `$HOME`.

## Operations

| Task | Command |
|---|---|
| Change the PIN (ends every session) | `bun run host pin` |
| Locked out after wrong PINs | wait until the time shown in the app, or reset with `bun run host pin` |
| Lost phone | `bun run host token --rotate`, then `bun run host pin` if the PIN may be known; pair the other phones again |
| Print the token | `bun run host token` |
| Stop exposing the host | stop `host serve` (`systemctl --user stop tesseract-host-shell`) |

Token rotation and PIN changes apply to the running daemon at once; no restart needed.

## Troubleshooting

- `Could not read the host's Tailscale IPv4`: run `tailscale up`, or pass `--bind`.
- `Refusing to bind …`: only loopback and Tailscale (`100.64.0.0/10`) addresses are allowed.
- App shows "Wrong PIN (n attempts left)": after 5 wrong PINs unlocking is locked for
  5 min, doubling with every further lockout (max 24 h).
- App cannot connect: check `curl http://<tailscale ip>:7701/v1/health` from another
  tailnet device and your Tailscale ACLs.
- Android: "Emulator network isolation could not create a user and network namespace":
  check `unshare --user --map-root-user --net true` (Debian/Ubuntu:
  `sysctl kernel.unprivileged_userns_clone=1`; Ubuntu 24.04+ AppArmor:
  `kernel.apparmor_restrict_unprivileged_userns=0`, or a profile for `unshare`). Only if that
  is impossible, set `TESSERACT_EMULATOR_ISOLATION=none` and accept the risk above.
- Android app in the emulator cannot reach a dev server on your machine or LAN: that is the
  isolation. Expose the server publicly, or allow its address with
  `TESSERACT_EMULATOR_ALLOW_NETS` (host loopback stays blocked whatever you allow, so bind the
  dev server to your LAN address).
- Android emulator `failed` with "did not boot": see `emulator.log` in the runtime dir; an
  adopted emulator that never booted stays `failed` until you stop it (Delete) or it exits.

## Direct access

The host workspace controller (`host workspace serve`, port 7702) is the default machine
([ADR 0015](../adr/0015-direct-access-by-default.md)); it needs no PIN, so treat its pairing link like an SSH key. It
listens on the Tailscale IPv4, or on `127.0.0.1` when Tailscale is missing or down; restart it once Tailscale is up
so phones can reach it. Projects are added with `host workspace add <path>` or from any client; new ones are
created in `TESSERACT_PROJECTS_ROOT`.
