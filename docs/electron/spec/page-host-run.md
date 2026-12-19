# Spec: Run on host page

Runs a Flutter Linux app directly on the host machine (not the sandbox) and shows its window in the app. Host-only: it sits behind the same host gate and lock header as the Host Shell page (see [page-host.md](page-host.md)). Daemon side: [host-shell runbook](../../runbooks/host-shell.md), contract in `docs/architecture/app-runs-and-emulator.md`.

Code: `apps/electron/src/renderer/pages/host-run/*`, `apps/electron/src/renderer/features/host-run/*`.

## 1. Page registration

| Field | Value |
|---|---|
| id | `host-run` |
| title | `Run on host` |
| nav icon | `play` |
| nav section | `host`, order `45` |

## 2. Layout

Two columns: a 340px side panel (scrolls) and the viewer (fills the rest).

Side panel, top to bottom:
1. **Project folder**: a mono text field, an absolute host path (inside a linked host project; the daemon validates it).
2. **Dart defines**: name/value rows with a remove button each, and `Add define`. At most 32 rows. Blank-name rows are ignored. `API_BASE_URL` / `http://localhost:8000/api/v1` is placeholder text only, never sent unless typed. Names must match `^[A-Za-z_][A-Za-z0-9_]*$` and be unique. Sent as `--dart-define=NAME=value`.
3. **Extra arguments**: one text field, appended after the defines.
4. **Actions**: `Run` (primary) or `Stop` (destructive) while a run is `starting`/`ready`; `Hot reload` and `Hot restart` while active and the run's `actions` list contains them; the run state label (`Starting`, `Running`, `Failed`, `Stopped`, `Exited`).
5. Notices: the start/stop/action error, and `run.error` from the daemon.

Right column: the host screen through the shared noVNC stage (`DisplayStage`), only while a run is active (otherwise the empty state `Nothing is running`), and below it the **Output** `LogPanel` (last 500 lines, `Copy` button, `No output yet.` when empty) once a run exists.

## 3. Behaviour

- **Extra arguments** are split like a shell would, without running one: whitespace separates words; `'…'` is literal; `"…"` keeps spaces and unescapes `\"` and `\\`; a bare `\` escapes the next character. An unterminated quote or a trailing backslash shows a toast and nothing starts.
- **Request**: `startHostAppRun({ target: "flutter-linux", cwd, dartDefines, args })`. Folder is required.
- **Polling**: `getHostAppRun(id)` every 1.5 s while active for the state; `getHostAppRunLogs(id, after)` every 1 s for new output lines (the cursor is the last `next`; a new run resets it).
- **Stop**: `stopHostAppRun(id)`. **Reload/restart**: `hostAppRunAction(id, "reload" | "restart")`.
- **Viewer session**: `hostDisplay()` supplies size, availability and the VNC password (null on a loopback display without one). Each connection gets a fresh single-use ticket and opens `WS /v1/host/display/vnc`; reconnect and overlays behave like the Display page ([page-display.md](page-display.md)).
- Secret-looking define values (`KEY`, `TOKEN`, `SECRET`, `PASSWORD` in the name) are masked by the daemon in logs.

## 4. Tests

`features/host-run/model.test.ts` covers request building, argument parsing (quotes, escapes, errors), the password mapping and the active-state check.
