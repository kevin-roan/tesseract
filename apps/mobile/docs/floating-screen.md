# Floating screen

A computer's screen or window in a small window over the app, so it can be watched while reading or typing in a chat.
It is opened from "Screens & windows" or the full viewer.

## What it does

- The header moves the window, the bottom right corner sizes it in the picture's shape. Very tall or flat pictures get bars.
- Four controls: view/control, open full screen, minimize, close. It starts with the
  access it was floated with: what the full viewer had, or what View/Control is set to in the list. The view/control
  button asks for control, gives it back, and cancels the request while it waits.
- Minimizing leaves a bubble that docks to an edge. Tap it to restore, hold it to close (also an accessibility action).
- The window and the bubble move above the keyboard with room for a chat's composer; the saved position does not change.
- When the session ends or fails, a note with "Reconnect" covers the picture.
- Android's back button is not intercepted.

## How it is wired

- `useFloatingScreenStore` (`features/floating-screen/store`) decides what floats: `float({ sandboxId, source, name, control })`,
  `minimize`, `restore`, `close`. Only the position (`frame`) and the bubble's `dock` are saved; nothing floats after a restart.
- `floating-screen-host` is mounted in `components/deferred-hosts` before `island-host`, so the floating chat stays on top.
  It is keyed by computer, source and access: another target starts a fresh session.
- `useDesktopSession` (`features/remote-desktop`) runs the page with `surface: "float"`, pinned to the target's computer, so
  switching computers does not stop it. Unpairing that computer closes it. Expanding makes it the active one again.
- `utils/frame.ts` holds the geometry as worklets. The height is never stored: it follows from the width and the picture.
- The page stays mounted while minimized, or hidden for a capture, so the session and its approval survive.

## Limits

- Only inside Tesseract: it is not system picture in picture and does not show over other apps.
- The stream keeps running while minimized and uses data and battery; close it to stop. It pauses with the app in the background.
- The full viewer and the floating window are separate sessions: with the computer's "ask" policy, moving between them asks again.
- There is no keyboard, pointer mode or full key bar in the window; open the full screen for those.
