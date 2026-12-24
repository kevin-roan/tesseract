# Floating chat

The phone's version of the desktop quick chat (`apps/electron/src/renderer/pages/floating-chat`).

## What each platform allows

| | iOS | Android |
| --- | --- | --- |
| Window over Tesseract | yes | yes |
| Window over other apps | no: iOS has no overlay API | yes, with "Display over other apps" |
| Shake over other apps | no: motion only reaches the app in front | yes, from the overlay service |
| Typing inside the island / notification | no: Live Activities cannot hold a text input, so the island shows progress and buttons only | inline reply |
| Voice from the island | no button: the island shows the run's progress instead (`StartRecordingIntent` is still in the code) | opens the window |
| Dropping onto the island | no | no |
| Dropping onto the chat window from another app | yes | yes |

On iOS the stand-ins over other apps are the "Ask Tesseract" App Intent (Shortcuts, Siri,
Action button, Back Tap) which asks for text without opening the app, and the Control Center control (iOS 18).

## Contract

- `useFloatingChatStore` decides what is on screen; everything that opens the chat calls `show({ runId, attach })`.
- Links: `tesseract://island/chat` and `tesseract://island/chat?attach=photos|camera|files|voice`.
- Actions (`IslandAction`): `chat { attach?, runId? }`, `ask { id?, text, uris? }` starts a **new chat**,
  `answer { id?, runId, questionId, answer }` answers a pending question. When `id` is set JS calls
  `completeAction(id, { ok, message })` once the controller accepted or refused it.
- `IslandRun.reply` (≤ 140 chars, one line) and `IslandRun.question` (single question, single select, 1–4 options of ≤ 40
  chars, text ≤ 140) are optional: older controllers leave them out.
  So are `IslandRun.steps` (tool calls so far) and `IslandRun.step` (the current one, ≤ 60 chars, never the command itself).
- App group keys (iOS): `island.actions`, `island.focus`, `island.dictation`
  (`{ phase: "recording" | "sending" | "sent" | "failed", startedAt, message? }`), `island.result.<id>`; Darwin notifications
  `com.kevinroan.tesseract.island.{action,focus,shared,dictation,result}`.
- Android: `FloatingChatActivity` renders the `TesseractFloatingChat` root component; the bubble lives in `OverlayService`.

## The window in the app

- `features/floating-chat/components/floating-window` is the in-app card: moved by its header, sized by its bottom right corner
  (`WINDOW_RESIZE_HANDLE`, kept free of controls in both hosts), clamped to the safe area and lifted above the keyboard.
  Position and size persist in the settings store (`floatingFrame`).
- `island-host` renders the chat button and the window. Minimizing keeps the window mounted (`mounted`), so drafts and queued
  replies survive; closing drops them. Both shrink the card into the chat button, at constant speed over `WINDOW_MOTION_MS`.
- `FloatingHostContext` tells hooks where they run: `null` on the app's screens, `app` or `window` in the floating chat.
  `useTakesDrafts` gives island drafts to the floating composer first, `useOwnsQueue` lets only one view send a chat's queued replies.
- `useScreenFocused` replaces `useIsFocused` in anything the floating chat uses: it is true where there is no navigator.
- Shake: `useDeviceShake` reads the accelerometer only while the app is in front; the tuning is `SHAKE` in `utils/constants.ts`.
  Over other apps on Android, the overlay service listens instead.
- Incognito covers names and titles in the floating chat's header, cards and task list. Message text is not hidden.
