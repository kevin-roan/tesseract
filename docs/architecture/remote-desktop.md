# Remote desktop

The phone lists this computer's real screens and windows, views one live and, once the desktop user allows it, controls
it with mouse and keyboard. Contract: `packages/protocol/src/schemas/desktop.ts` (constants in `desktop-constants.ts`).

## Overview

```mermaid
flowchart LR
  app["Desktop app (publisher)<br/>capture, encode, inject input,<br/>approvals"] <-->|"WS /v1/desktop/publish"| hd["Host shell daemon (broker)<br/>port 7701"]
  hd <-->|"WS /v1/desktop/view"| page["/ui/desktop on the phone (viewer)"]
```

- **Publisher**: the desktop app. It decides every approval and checks control again before it injects input.
- **Broker**: `tesseract-controller host serve`. It relays, fans video out and gates input.
- **Viewer**: the phone's WebView page, one socket per viewed source.

Video is not stored. It takes the same tailnet path as the Android and iOS screens: no WebRTC, no public relay.

## Daemon (broker)

Code: `apps/controller/src/host/desktop/`. `broker.ts` holds sessions and streams, `locality.ts` the publisher check,
`audit.ts` the log. `host/server.ts` wires the routes, listed in the blueprint §5.7.

### A session

```mermaid
sequenceDiagram
  participant V as Viewer
  participant D as Daemon
  participant P as Desktop app
  P->>D: POST /v1/desktop/publisher-ticket, WS publish, hello
  V->>D: WS view (ticket, source, control)
  D->>V: state waiting
  D->>P: request (viewer, sourceId, control)
  P->>D: decision (view, control)
  D->>P: start-stream (streamId, maxSize, maxFps, bitRate)
  P->>D: stream (size), then binary video
  D->>V: meta, state streaming, binary video
  V->>D: input
  D->>P: input (only with control)
  V--xD: socket closes
  D->>P: stop-stream (last viewer), viewer-left
```

| What happens | Viewer gets |
|---|---|
| Declined, no answer in 60 s, or policy `off` | `denied`, closed |
| Allowed, capture not started yet | `connecting`, then `meta` + `streaming` |
| `stream-ended` | `source-gone` (`error` for reason `error`), closed |
| `stop-all`, `view: false` later, policy set to `off`, phone unpaired, 8 h passed (policy `ask`) | `ended`, closed |
| The desktop app disconnects | `offline`; the socket stays open and is asked for again at the next `hello` |

An unanswered `request-control` is dropped after 60 s; viewing goes on and the publisher gets `control-released`. After a
publisher restart the viewer asks for control again only if it held or was waiting for it.

### Streams

- Viewers of the same source and codec share a stream; the first viewer's `maxSize` and `maxFps` win. Limits: 4 viewers,
  8 streams. Without a usable `codec` the stream is JPEG when the publisher supports it.
- Fan-out is the one of the Android screen (`screen-sync.ts`). A late viewer gets the config and the frames since the
  last key frame; the daemon asks for a key frame only when it has none cached.
- A viewer with more than 512 KiB buffered skips frames until a key frame, which the daemon requests when its socket
  drains (at most one request a second per stream).
- While a viewer is behind, `tune` lowers bit rate and fps by 30 % at most every 2 s. After 10 s without congestion they
  go up about 15 % every 5 s, back to the start values.
- Stream ids go round 0..255, so late messages about a stopped stream do not hit the next one.
- The publisher answers `ping` (every 15 s) with `pong`; after 45 s of silence it is dropped.

### Who may publish

`POST /v1/desktop/publisher-ticket` needs the **host token**; device tokens get 403. The ticket only opens
`/v1/desktop/publish`, and viewer tickets do not. Both the ticket request and the upgrade must also come from this
computer. A loopback peer alone does not prove that, because of how the daemon is reached:

| Setup | Daemon binds | A phone's connection arrives from | How it is told apart |
|---|---|---|---|
| System Tailscale | the tailnet IPv4 | the phone's tailnet address | the desktop app connects to the bind address, so its peer address **is** the bind address; WireGuard does not let another node use it |
| `tailscale serve` in front | tailnet IPv4 or loopback | this computer | `X-Forwarded-*`, `Forwarded`, `X-Real-IP` or `Tailscale-*` headers are refused |
| Tesseract Network (embedded node) | loopback | `127.0.0.1`, raw TCP, **no headers** | the node's whois socket (`TESSERACT_TAILNET_WHOIS_SOCKET`) knows the peer behind a loopback port: 404 is local, a match is refused, no clear answer is refused too |

Not covered:

- The embedded node has no whois socket on Windows, so there the host token is the only barrier for a proxied peer.
- A hand-made raw TCP forward to the loopback port (`tailscale serve --tcp`, `ssh -L`) looks local.

### Viewers and input

- Listing sources and getting a viewer ticket need an unlocked (PIN) session. The ticket remembers the session's device,
  so the approval prompt names the paired phone (`host` for the host token). Behind the embedded node the address shown is
  `127.0.0.1`.
- `input` without control is dropped (`input-rejected`, audited at most once a second). With control each viewer has a
  bucket of 240 events a second; the excess is dropped and audited once per burst (`input-throttled`).
- Unpairing a phone (`DELETE /v1/auth/devices/:id`) ends its viewers at once.
- Publisher messages may be 8 MiB; every other host socket keeps the 1 MiB limit (close 1009).

### Audit

Every `DesktopAuditEntry` is appended to `desktop-audit.jsonl` in the host shell state directory (0600, rotated once to
`.1` past 1 MiB). The last 500 are served at `GET /v1/desktop/audit`. Input contents are never logged.

## Mobile app

Code: `apps/mobile/src/features/remote-desktop`; routes `host/desktop/index` and `host/desktop/view`.

- **Entry.** The Machine tab shows **Screens & windows** when a host is paired with the selected computer
  (`useDesktopEntry`). Its subtitle is the source count or the reason nothing is shared. A locked host goes through the PIN
  screen (`/host?next=desktop`) and returns to the list.
- **Sources.** `GET /v1/desktop` through the host session client, polled every 10 s while the list is focused. Previews load
  with `expo-image` and the session's `Authorization` header, uncached, and reload on pull to refresh. Notices cover: desktop
  app not connected, policy `off`, capture not permitted, Wayland (no window list), no input, and a daemon from before this
  feature (404). **View and control** / **View only** picks what a tap asks for; view only adds `view=1` to the page URL.
- **Viewer.** `DisplayStage` + `RemoteSurface` with a `desktop` page session: a fresh ticket on load and on every
  `desktop-need-ticket`. The page owns reconnecting; the app maps `desktop-state` to the header label. After `denied`,
  `ended`, `error` or `source-gone` (also in full screen) the toolbar offers **Reconnect**, which reloads the page with a
  fresh ticket, view only if control was refused, revoked or given back. A ticket that can't be fetched (resuming before
  the network is back) is retried with backoff.
- **Quality.** Frame rate (15 / 6 fps) and share of dropped frames (10 / 30 %), only above 200 kb/s: a still screen sends
  few frames on a good link.
- **Full screen.** Only the keyboard and exit buttons stay over the picture; the floating chat button hides
  (`useFullscreen`).
- **Touch.** The page blocks iOS text selection on the stage (`blockNativeTouch`), which would open the edit menu and cancel
  two-finger scrolling.
- **Keyboard.** The button sits next to full screen. The page raises the phone keyboard; the native bar above it adds Esc, Tab, arrows, combos and sticky
  Ctrl / Alt / Shift / Meta. A held modifier applies to the next key pressed **on the bar**, which shows letters and digits
  while one is held; text typed on the phone keyboard goes to the page as plain text. Ctrl+Alt+Del can't be sent.
- **Rotation.** The viewer sets its own stack `orientation: "all"` (`useRotationToggle(true)`), so leaving it restores
  portrait. `lockAsync` is not used here: it conflicts with react-native-screens on iOS.

## Desktop app (publisher)

Code in `apps/electron`:

| Where | What |
|---|---|
| `src/core/remote-desktop/` | `session.ts` (policy, approvals, grants, last gate before input), `publisher.ts` (socket to the daemon), `sources.ts`, `nal.ts` |
| `src/core/remote-input/` | `injector.ts` (validation, order, held keys) and one backend per platform |
| `src/main/services/remote-desktop.ts`, `desktop-capture.ts` | source list, capture window, tray, notification, settings |
| `src/renderer/features/remote-desktop/capture/` | capture and encoding, in the hidden window |
| `src/main/ipc/remoteDesktop.ts` | IPC service `remoteDesktop`; the `capture*` methods only accept the capture window |

**Connection.** While the local host shell runs, main asks for a publisher ticket with the host token and opens the socket.
It goes to the daemon's bind address: when the pairing URL is a `tailscale serve` name it tries this computer's tailnet
IPv4 addresses, then loopback. Retries back off from 1 to 30 s, also after a 403. After close code 4000 (a newer publisher
took over) it stays off until the host shell's address or token changes, or the app restarts.

**Capture.** `desktopCapturer` lists screens and windows; the app's own prompt is left out. The hidden window opens when a
viewer is let in and closes after 30 s without streams. It reads frames with `MediaStreamTrackProcessor` and encodes H.264
(Annex B, constrained baseline first) or JPEG. Chromium sends a frame only when something changes, so the last one is kept
for key frames on a still screen. A key frame goes out at least every 3 s while the picture changes. When main reports more
than 512 KiB buffered, frames are skipped before encoding. If H.264 fails once, only JPEG is offered until the app restarts.
Without a tray, closing the main window ends sharing.

**Hyprland** (`src/core/hyprland.ts`, `core/remote-desktop/hyprland-capture.ts`, `core/remote-input/hyprland.ts`). Used
when `HYPRLAND_INSTANCE_SIGNATURE` is set and `grim -T` exists, else the portal path. Source ids are
`screen:hypr:<output>` and `window:hypr:<stableId>`. Main grabs JPEGs (up to 20 a second, 4 while nothing changes; equal
pictures are skipped) and sends them to the capture window as `image` commands, which encodes them like any other frame.
A source that fails three times in a row is gone. If the viewed window cannot be focused, input is dropped, so nothing is
typed into another window.

**Approvals.** Setting `remoteDesktopPolicy` in `config.json`, Settings › Remote desktop:

| Policy | View | Control |
|---|---|---|
| `off` | denied | denied |
| `ask` (default) | asks | asks |
| `view` | allowed | asks |
| `control` | allowed | allowed |

The prompt is a small always-on-top window, sized to its content, that does not take the focus, plus a notification. No answer in 60 s, or closing
it, means deny. While a prompt is open **nobody's** input is injected, so a device in control cannot click "Allow". While
someone views, the tray and a banner in the app offer **Stop sharing**; the banner also has **Revoke control** per device.
Revoking drops queued input and lifts held keys and buttons. Decisions are logged under `remote-desktop`, without input
contents.

**A phone that comes back.** The page closes its socket in the background and returns as a new viewer. What it held is
remembered for 2 minutes after `viewer-left`, in memory only, per device id + address + source, and used once:

- It never gives more than was held. If the phone released control first, only viewing is remembered. `control-released`
  carries `leaving: true` when the socket closed, which is how the two are told apart.
- **Revoke control** drops the control part of everything remembered for that device. A denial drops all of that device's
  grants. Stop sharing, a policy change, losing the daemon and quitting drop everyone's.
- The 8 h limit counts from the first approval, also across returns.
- During those 2 minutes the banner is gone because nobody is viewing; changing the policy clears the memory.

Behind the embedded node every phone has the address `127.0.0.1`, so there the device id and source are the whole key.

## Platform permissions & limitations

| Platform | View | Control |
|---|---|---|
| Linux X11 | works | `xdotool`; exact positions |
| Linux Wayland, Hyprland | screens and windows on every workspace, no picker: `hyprctl` lists, `grim` 1.5 captures | `ydotool` service for clicks and wheel; Hyprland places the pointer, so positions are exact (a lone move is followed by a one pixel `ydotool` nudge, or apps would not see it until the next click). `wtype` types (any layout, not affected by remappers such as `keyd`); without it `ydotool` does Controlling a window switches to its workspace |
| Linux Wayland, other | no window list: one entry, and the portal's picker opens on the computer when viewing starts (again when a phone returns) | `ydotool` with `ydotoold` and a socket the user can write to. Turn pointer acceleration off for correct positions. With several screens the picked one is guessed by size |
| macOS | Screen Recording permission, then reopen the app | Accessibility permission. `osascript` (JXA) posts Quartz events; viewing a window brings its app to the front, not that exact window |
| Windows | UAC and sign-in screens cannot be captured | PowerShell helper with `SendInput`. Input to elevated apps is blocked unless Tesseract is elevated (UIPI). Blocked where Constrained Language Mode forbids `Add-Type` |

- Viewer text is never part of a shell command or script line: `xdotool type -- <text>` as one argument, stdin for
  `ydotool`, JSON for the macOS and Windows helpers.
- Letters and shortcuts use US key positions on macOS, Windows and Wayland; free text is layout-independent there except
  with `ydotool`, which types on a US layout.
- A `click` message is one click; `count` only sets the macOS click state.
- A device with control can do anything the user can, including changing this setting. The policy limits who gets control,
  not what they do with it.
