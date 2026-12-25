# Mobile app

`apps/mobile` (`@tesseract/mobile`) is the Expo SDK 56 / React Native 0.85 app with expo-router. It is a port of the
desktop app to the phone: same look, same pages, same controller API. It talks to controllers only through
`@tesseract/client`, and wire types come from `@tesseract/protocol`.

- Rules, look and motion: [rewrite.md](../mobile/rewrite.md). Shared components: [kit.md](../mobile/kit.md).
- A paired controller is a **machine**. `runtime: "host"` is direct access, the default
  ([ADR 0015](../adr/0015-direct-access-by-default.md)); `runtime: "sandbox"` adds display and sync. The host emulator
  and iOS Simulator work on both (see [Devices](#devices-host-shell)).
- A host workspace and the sandbox on the same computer (its `Health.localSandbox`, linked by `useMachineLinks`, or
  when one claim pairs both) are **one computer**: one row in the machine switcher and on Computers, named by the host.
  Each project runs on one side, remembered per project (`project-modes` store): the Projects tab lists every project
  of the computer once, opening one makes its side the active machine, and the project screen has a Sandbox / Host
  switch (a side without the project is disabled; nothing is copied).
- **Feature flags** (`src/lib/features.ts`): `EXPO_PUBLIC_TESSERACT_FEATURES` is a comma list read at build time.
  `sandbox` is off by default: sandbox-only UI (display, sync, linking a sandbox to the host emulator, sandbox setup
  copy) shows only when the build lists `sandbox` or the active machine reports `runtime: "sandbox"`, so an existing
  sandbox pairing keeps working. Computer discovery and auto-connect prefer the desktop over a sandbox unless the flag is on.
- State handling: [ADR 0008](../adr/0008-mobile-server-state-react-query-and-events.md).

## Source layout

| Path (`src/`) | What it is |
|---|---|
| `app/` | routes: each composes components and calls one screen hook |
| `components/ui/` | the kit; also `components/{markdown,log-view,web-surface,time-series-chart}` |
| `features/shell`, `features/machines` | tab bar; Machine tab, machine switcher and notices |
| `features/sandbox` | machine connection, queries, mutations, streams, projects, runs, terminals, display. The name predates direct access |
| `features/{chat,chats,inbox,attachments,voice}` | composer, conversations, inbox |
| `features/speech` | reading replies aloud ([Read aloud](#read-aloud)) |
| `features/{issues,files,app-runs,storage}` | project tools |
| `features/{host-shell,analytics,claude-account}` | host shell and devices, usage, Claude accounts |
| `features/{onboarding,account,settings,tailnet,island}` | entry screens, settings, embedded tailnet, work indicator ([island.md](../../apps/mobile/docs/island.md)) |

Each feature has `api/ components/ hooks/ store/ types/ utils/` as needed.

## Launch

- Nothing plays at launch. The native splash hides with a 120 ms fade on the first frame after the paired machines are
  hydrated; fonts (4 Inter, 2 Geist Mono faces) delay it by at most 100 ms.
- The island, inbox notifier and update prompt load through `components/deferred-hosts` once the app is idle.
- `plugins/babel-direct-icons.js` rewrites phosphor icon imports to one file per icon, so the barrel is never evaluated.
- expo-router uses the sync import mode on native. Release builds load a route's module the first time it opens;
  development builds load every route at start to validate its exports, so they start slower.

## State

Entries in the machine list also keep `machineKey` (`runtime:sandboxId`). Pairing a machine that is already listed, by
address or by token with no conflicting key, updates its entry and address instead of adding another.

| Kind | Where | Details |
|---|---|---|
| Paired sandboxes, active sandbox | `useSandboxStore` (zustand + `persist`) | persisted through `expo-sqlite/kv-store` (`list-storage`), `localStorage` on web. Holds id, name and base URL, never the token |
| Tokens | `token-storage` | `expo-secure-store` with `WHEN_UNLOCKED_THIS_DEVICE_ONLY` on iOS/Android. On web: `localStorage`, which is weaker and only meant for development |
| Link state, issues | `useConnectionStore` | `idle`, `connecting`, `open` or `closed` per sandbox, from the events socket; plus an issue (`unauthorized` or `incompatible`) set from socket errors and cleared on `hello` or when the link is removed |
| Server state | `@tanstack/react-query` | query keys `["sandbox", <sandboxId>, …]` (`api/query-keys.ts`), so sandboxes never share cache entries |

The query client (`src/lib/query-client.ts`) uses `staleTime` 5 s and
retries twice, but only for network errors, 5xx, 408 and 429. It never
retries 4xx or mutations. On native it is wired to `AppState` (focus) and
`expo-network` (online).

## Live updates

`AppProviders` (root layout) mounts `QueryProvider` and
`SandboxEventsBridge`. The bridge hydrates the store and runs
`useSandboxEvents` for the active sandbox:

1. `client.openEvents()` gets a ticket, opens `WS /v1/events`, and reconnects
   with exponential backoff (1–30 s). A ping watchdog (about 60 s without a
   frame) forces a reconnect.
2. On `hello` (every new connection) it calls `resyncSandbox`, which
   invalidates the sandbox's queries, because the socket does not replay
   missed events.
3. Every other event goes through `applyServerEvent` (`api/cache.ts`), which
   upserts the object into the matching lists (respecting `?projectId=`
   filters) and detail queries. `artifact.created` also patches its build's
   `artifacts`. `status` events are prepended to an activity list capped at 20.
4. When the app returns to the foreground, a closed socket reconnects
   immediately, also after the client gave up. When the network comes back
   (`expo-network`), a pending backoff is skipped.
5. A 401/403 on the ticket request sets the `unauthorized` issue; a `hello` (or
   `GET /v1/health`) with another `protocolVersion` raises
   `ProtocolVersionError`, ends the stream and sets `incompatible`. The hub then
   shows "Pairing no longer valid" or "Version mismatch" with **Pair again**,
   which opens `/pair` with the URL and name filled in (the QR scanner stays
   available because there is no token).

Streams stay out of react-query. `use-log-stream` (process and build logs)
and `use-agent-run-stream` hold bounded buffers (`use-stream-buffer`) and
reconnect with a fresh ticket after an abnormal close (the controller drops
slow sockets at 16 MiB of backlog and expects clients to come back). They give
up after 5 drops in a row that never opened (for example a deleted process)
and show the generic "Can't reach the sandbox" error, because a browser
WebSocket cannot tell a 404 at upgrade from a network error.

## Navigation and onboarding

The native splash hides on the first frame after the paired machines are
hydrated, so that frame already knows whether the device is paired; fonts never
block it. Routes are split with `Stack.Protected`:

| Guard | Routes |
|---|---|
| at least one machine | `(tabs)`, `sandbox/*` |
| no machine | `(onboarding)`: `welcome` |
| none (always reachable) | `pair` |

- The tabs never render without a machine.
- Pairing (scan, deep link or manual) opens the Chats tab. From onboarding
  the guard flips and its history is dropped, so back does not return to it.
- Removing the last machine flips the guard back and opens onboarding.
- `pair` stays outside both guards, so `tesseract://pair?…` deep links,
  **Add a computer** and **Pair again** work in both states.

## Screens (expo-router)

| Route | Purpose |
|---|---|
| `(tabs)/index` | **Chats**: Claude Code sessions (`GET /v1/sessions`) and runs as one list, grouped by project by default (with the project's framework badge; chats outside every project by their `cwd` folder, else **Other**), or by date; All / Running / Needs you, search, project filter; docked composer. Chats appear on their own: nothing to sync or link |
| `(tabs)/projects` | All / Active / Idle (and Websites when something listens), project cards with a chat button and a rename/remove menu; Active also lists running work with Stop. Projects come from the controller (auto-discovered from Claude Code chats); the empty state offers an optional **Open folder** |
| `(tabs)/issues` | issues of every project, grouped by status; filter, new |
| `(tabs)/machine` | resources, processes (log, stop), recent builds and chats, tailnet identity, and rows for files, terminals, analytics, activity, devices, Claude accounts, display (sandbox only) and settings |
| `(onboarding)/welcome` | **Pair with your computer**: continue with Tailscale (the desktop app signed in to the same account pairs on its own), or **Scan a pairing code** from the desktop app (desktop app, command line or server steps), a notice that Claude works on real files with no isolation, **Enter details by hand** and the account entry. No Docker or sandbox setup |
| `pair` (modal) | QR scanner (`expo-camera`; a scanned code pairs at once) plus the manual form; `?manual=1` leaves out the scanner. The `tesseract://pair?…` deep link pre-fills the form and needs a tap on **Add computer**. Loopback addresses are explained: they point at the phone (still allowed, for simulators) |
| `settings/index`, `settings/{account,voice,about}` | Accounts, appearance, voice, display input, work indicator, Live Activity; account and devices; the **Read aloud** controls; speech to text (Gemini or whisper.cpp on the computer, or Apple dictation on an iPhone or iPad, which shows the words live and uploads nothing to the computer); app info and OTA updates |
| `settings/providers/index`, `settings/providers/[id]`, `settings/add-provider` | The computer's agent providers (`/v1/providers`): turn them on, the default for new chats, status with the install or sign-in command, API key, name and color, models (favorite, hide, reorder, add), paths and arguments, environment variables; add, delete or reset one. A computer too old for providers says so |
| `sandbox/projects/new` | **Open folder** (browser over `client.hostFolders`, direct access only), **Clone** with a live log, **Create** |
| `sandbox/projects/[id]` | pill tabs: Overview, Chats, Issues, Run, Builds, Git, Files, and Sync on a sandbox only |
| `sandbox/builds/[id]` | stage, progress, live log, artifacts with download, cancel |
| `sandbox/agent/[id]` | headless Claude run: streamed events, result, tokens used, continue (`resumeSessionId`), cancel |
| `sandbox/terminals` | **Terminals** tile of the Machine tab: shells and Claude sessions per project; new, close |
| `sandbox/terminal/[id]` | xterm page in a WebView (`shell` or `claude`) |
| `island/[action]`, `island/run/[id]` | targets of `tesseract://island/{open,capture,share}` and `tesseract://island/run/<id>`: dispatch the island action (capture sheet, shared-items attach flow, open the run or the Chats tab) and leave the route at once |
| `sandbox/display` | sandbox feature only (redirects home on a direct access machine with the flag off). noVNC page in a WebView, loaded only while `display.available` and `display.vnc.available` are true; otherwise it explains whether X or VNC is down and offers **Check again**. The single-use page URL is dropped during an outage so recovery fetches a fresh ticket |
| `host/desktop/index` | **Screens & windows** tile of the Machine tab (shown once a host is paired): the computer's real screens and windows with previews, opened with control or view only. See [remote-desktop.md](remote-desktop.md) |
| `host/desktop/view` | one screen or window live (`/ui/desktop` in a WebView): connection state and quality, View/Control, pointer modes, keyboard with a shortcut bar, landscape, full screen |

## Read aloud

The speaker button beside Copy reads one of Claude's replies with a Piper voice from the computer the chat is on
(`services/piper-speech`, clips played with `expo-audio`), or with the device's own voices (`expo-speech`) when that is
chosen, no Piper voice is downloaded, or Piper fails. Piper voices are downloaded, picked and deleted in the voice list. What it says is written first by a small model of the
reply's provider (`POST /v1/tts/script`), so no markdown is read out; when that fails the reply itself is read. A bar under the messages shows the sentence being read, with skip, pause and speed. Speed, pitch, volume and
voice are saved on the device and change from the bar or from Settings.

- `services/speech-player` is the only writer of `useSpeechStore`; components read it with narrow selectors, because
  progress changes many times per reply. A reply is read under its run id, so it keeps going when it becomes an earlier turn.
- `useStopSpeechOnLeave` (in `useAgentRunScreen`) stops the reading once no open view shows that chat. Switching to
  Changes, a follow-up turn, and expanding the floating chat keep it going.
- The native module is looked up optionally: builds without it hide the button, the bar and the settings row. Adding it
  changed the fingerprint, so it needs a new native build and does not arrive over the air.

## Devices (host shell)

The host daemon (`features/host-shell`, route `host/index`, the **Devices** row of the Machine tab) shells, starts and
stops the host Android emulator and iOS Simulator, streams their screens (`host/android`, `host/ios`: touch, keys,
rotation, fullscreen) and keeps their stream settings (`host/stream`). It works the same on direct access and on a
sandbox:

- **Which host.** The host shell is paired per machine entry (`useHostStore.hosts[sandboxId]`, by a claim's
  `host-shell` step or the Host shell QR code). `selectHostOwner` also finds it from the other side of the same computer
  (`workspaces`: sandbox ↔ host workspace), so a direct-access machine reaches the host paired from its sandbox and back. Unpair forgets that shared entry.
- **Link.** On direct access the host daemon links the emulator and Simulator to the controller on the same computer by
  itself (`link.local` in the host Android/iOS status). The device page shows **Linked to this computer** (Waiting while
  no controller runs) and never asks to link a sandbox; isolation notices and the isolation link block are hidden.
  On a sandbox the **Sandbox link** card, Link / Unlink and the isolation warnings stay as before (Link stays behind
  `sandboxFeature`), and a local link is shown next to the Link button.
- **Run viewers.** App runs with `viewer: "android"` / `"ios"` open the device screens on both runtimes; only `display`
  runs are dropped on direct access (`isHostViewer`). The project header's emulator action (show, open on emulator,
  set up) is offered on both, and an unavailable Android or iOS target offers **Set up emulator** / **Set up simulator**,
  which opens the host page.

### Run on host

The host screen offers **Run on host** (`host/run`, `useHostRun`). It starts a Flutter Linux app
directly on the host (`POST /v1/host/app-runs`, target `flutter-linux`) from an absolute folder inside a linked host
project, with optional `--dart-define` rows (`API_BASE_URL` is only placeholder text; blank rows are dropped, names are
validated, duplicates rejected) and extra arguments split with `splitArgs`. The run state and the last 300 output lines are
polled every 1.5 s (`getHostAppRun`, `getHostAppRunLogs(id, after)`); **Hot reload** and **Restart** show when the run
offers them (`hostAppRunAction`), **Stop** ends it. **Show screen** opens `host/display`: the host's virtual display as the
noVNC page (`/ui/vnc` on the host daemon with a fresh ticket and the display password) in the same WebView session as the
sandbox display, with the same ticket reconnect, fullscreen and reconnect action. Request building lives in
`features/host-shell/utils/run.ts`, the page URL in `utils/display.ts`.

## WebView pages

The terminal and display screens embed controller-served pages through
`RemoteSurface` → `WebSurface` (`src/components/web-surface`:
`react-native-webview` on native, `<iframe>` on web):

```text
<baseUrl>/ui/terminal#ticket=<ticket>&session=<terminal id>
<baseUrl>/ui/vnc#ticket=<ticket>&password=<vnc password>[&viewOnly=1]
```

- URLs come from `client.terminalPageUrl(id)` / `client.vncPageUrl()`, each with a fresh ticket.
- `WebSurface` only accepts messages from the machine's origin
  (`allowedOrigin`) and pins navigation to it; other links (for example OSC 8
  links in the terminal, which xterm confirms first) open in the OS browser.
- The message contract is in [protocol.md](protocol.md#webview-bridge)
  (`@tesseract/protocol/bridge`). The page asks for a new ticket
  (`terminal-need-ticket`, `vnc-need-ticket`) when its socket drops. The app
  answers automatically, up to 4 times with backoff and again when the app
  returns to the foreground: native via injected `window.tesseract.reconnect(ticket)`,
  web via `postMessage({ type: "tesseract-reconnect", ticket })`. It never
  reconnects after `exited` or `error`, and reloads the page if the WebView
  process was terminated.
- Secrets travel only in the fragment, and the page strips it from its history
  ([protocol](protocol.md#authentication)).

## Web build

The web target is for development only and has not been checked since the rewrite.

## Dev build requirement

`react-native-webview`, `expo-camera`, `expo-secure-store`, `expo-sqlite` and
`expo-speech` are native modules. Use a development build: `bun run android` / `bun run ios`
in `apps/mobile` (`expo run:*`), or an EAS development build. Then run
`bun run mobile` for Metro. Expo Go is not supported for this feature,
because it ships its own module versions and cannot open custom `tesseract://`
links. Native folders are generated (continuous native generation) and
gitignored.

Config plugins for native permissions and settings (camera usage text, secure
store) belong in `app.json` → `plugins`. Rebuild the dev client after changing them.

## Adding a screen (CODING.md)

1. **Route file** in `src/app/sandbox/…`, registered in the root `Stack` if it
   needs options. It only composes components and calls one screen hook, with
   no data logic and no constants.
2. **Screen hook** in `features/sandbox/hooks/use-<screen>.ts`: queries,
   mutations, navigation and derived view data.
3. **Data access** via `use-sandbox-queries` / `use-sandbox-mutations`
   (add a query key to `api/query-keys.ts`). If a new `ServerEvent` affects
   the data, extend `api/cache.ts`.
4. **Components**: reuse `src/components/ui` first. Feature-specific ones go
   in `features/sandbox/components/<name>/index.tsx` with `styles.ts` next to
   them. Labels, icons and state tones go in `features/sandbox/utils/`, not in
   UI files.
5. **No unnecessary comments.** Typecheck with `bun run typecheck` in
   `apps/mobile` (`tsc --noEmit`), run `bun run test` there (jest) and
   `bun run lint` (`expo lint`), and add tests under `apps/mobile/tests/`.

New wire features start in the blueprint and `@tesseract/protocol`, then
`@tesseract/client`, then this module ([monorepo.md](monorepo.md#adding-things)).
