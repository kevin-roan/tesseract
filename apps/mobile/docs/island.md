# Island (Live Activity, share extension)

The home and lock screen widgets share its native module and extension: [widgets.md](widgets.md).

## What lives where

| Path | Purpose |
| --- | --- |
| `modules/tesseract-island/index.ts`, `src/types.ts` | JS API and the `IslandState` / `IslandAction` / `SharedItem` types shared with the controller. |
| `modules/tesseract-island/ios/` | Expo module `TesseractIsland` (Swift): starts/updates/ends the Live Activity, emits push tokens, drains the action queue, app-window capture, crop, Vision OCR, reads the shared inbox. |
| `targets/island/` | Widget extension (`@bacons/apple-targets`, iOS 17): `IslandLiveActivity` (lock screen + Dynamic Island UI), `StopRunIntent` / `CaptureIntent`, `IslandWidgetBundle`. |
| `targets/share/` | Share extension (iOS 16.4): `ShareViewController` writes shared images/text/URLs/files into the app-group inbox and opens the app. |
| `plugins/with-island/` | Config plugin: `NSSupportsLiveActivities`, `NSSupportsLiveActivitiesFrequentUpdates`, app-group entitlement (iOS) and `android.js` (Android). |

`IslandAttributes.swift` is duplicated in `modules/tesseract-island/ios/` and `targets/island/` on purpose (a pod and an extension cannot share sources); keep both copies byte-identical, `ContentState` mirrors `IslandState` key for key.

## App-group contract

App group: `group.com.kevinroan.tesseract`.

- Action queue: `UserDefaults(suiteName:)` key `island.actions` holds a JSON string with an array of `IslandAction` (`stop`, `capture`, `open`, `share`, `chat`, `ask`, `answer`, see `src/types.ts`). Intents in the widget append to it and post the Darwin notification `com.kevinroan.tesseract.island.action`. The module drains the queue and emits `onIslandAction` per item when JS is listening; otherwise items stay until `drainActions()`.
- Shared inbox: `<container>/shared-inbox/` with the copied files and `manifest.json` (array of `{ id, kind, file, text, name, mimeType, sizeBytes, createdAt }`). The share extension posts `com.kevinroan.tesseract.island.shared`; the module emits `onSharedItems { count }`. `takeSharedItems()` copies files into `Caches/shared/` and deletes the inbox.
- Push tokens: `onPushToken { kind: "activity", token, activityId }` after `startActivity`, and `{ kind: "push-to-start", token, activityId: null }` on iOS 17.2+. The controller sends the same `IslandState` JSON as the APNs `content-state`.

## Deep links emitted by the extensions

- `tesseract://island/open` (tap on the activity, "Open" without a running run)
- `tesseract://island/run/<runId>` ("Open" with a running run)
- `tesseract://island/capture` ("Capture" button)
- `tesseract://island/chat?attach=photos|camera|files|voice&runId=<id>` (opens the [floating chat](floating-chat.md); both parameters are optional, unknown values are dropped)
- `tesseract://island/share` (share extension after writing the inbox)

## Screen capture

`captureScreen("app")` snapshots the app's own key window only; `captureScreen("screen")` rejects on iOS. `cropImage` and `recognizeText` work in image pixels with a top-left origin.

## Builds

Targets and entitlements changed, so a new development build is required (from the repo root):

```sh
scripts/ios-build.sh development
```

The development profile sets `APP_VARIANT=development`, which gives the app, the
share extension and the widget the bundle ids `com.kevinroan.tesseract.dev`,
`.dev.share` and `.dev.island`, so the dev client installs next to the production
app. Both variants share the app group `group.com.kevinroan.tesseract`. For Live
Activity pushes to the dev build set `TESSERACT_APNS_BUNDLE_ID=com.kevinroan.tesseract.dev`
and `TESSERACT_APNS_ENV=sandbox` on the controller.

`ios/` is generated (`npx expo prebuild`), never edit it by hand.

## JS feature module

`src/features/island/` owns everything above the native module:

```text
src/features/island/
├── components/   island-host (mounted once in the root layout, paired only) · island-capsule (the floating chat button)
│                 · capture-sheet
│                 · capture-source-step · crop-step · text-confirm-step · attach-target-sheet
│                 · draft-preview
├── hooks/        use-island-host (composes the rest) · use-island-state · use-live-activity · use-island-actions
│                 · use-island-dispatch · use-island-route · use-capture-flow · use-crop-box · use-attach-target
│                 · use-draft-injection · use-now
├── services/     image-size.ts (`Image.getSize` for shared/library images before cropping)
├── store/        island-store.ts (zustand, in-memory)
├── types/        AttachDraft, CaptureSeed, CaptureStep, AttachDestination, crop geometry types
└── utils/        state.ts (queries → IslandState) · crop.ts (screen ↔ image pixels, clamping, corner resize)
                  · shared.ts (SharedItem → draft/seed) · actions.ts (deep-link → IslandAction) · destinations.ts
                  · capture.ts · format.ts · stats.ts · constants.ts
```

### Derived state

`useIslandState()` builds an `IslandState` from `useAgentRuns()`, `useProcesses()`, `useBuilds()`, `useProjects()`
and `useUsage(7)` plus the active sandbox. Runs are the non-final agent runs (title = first prompt line, ≤ 60 chars),
commands are non-final builds (`Build <target>`) followed by active processes, usage comes from the 7-day
`UsageReport` (today = last `daily` entry: `totalTokens`, `sessions`, `messages`; week = `totals.totalTokens`).

### Live Activity sync (`useLiveActivity`)

Off by default on iOS, where push notifications report runs; Settings › Live Activity turns it on. While it is off the
app withdraws its tokens from every paired computer (`api/live-activity.ts`), or they could still open one.

- Any run or command → `startActivity(state)` (Android 13+ asks for the notification permission first).
- Changes → `updateActivity(state)`, throttled to 1 s and skipped when the JSON (minus `updatedAt`) is unchanged.
- Nothing running → `endActivity()` right away, with no empty state in between. Only an activity left over from before the
  launch gets a 5 s grace, for the state to load.
- A start that fails is logged (`[island]`, Settings › About › Send logs) and tried again when the app returns to the front.
- The iOS module keeps the latest push tokens and sends them again when JS starts listening: iOS hands them out at launch,
  before the island code is loaded.
- `onPushToken` → `client.registerLiveActivity({ kind, token, activityId })` on the active sandbox. The app no longer sends
  `pinned`; the controller accepts it from older versions and ignores it.

### Actions and deep links

`useIslandActions` subscribes to `onIslandAction` / `onSharedItems` and drains `drainActions()` + `takeSharedItems()`
on mount and whenever the app returns to the foreground. `useIslandDispatch` maps actions: `stop` → cancel the run,
`open` → `nav.agentRun(id)` or the Agents hub, `capture` → capture sheet, `share` → shared items into the attach flow, `chat` → floating chat.
`ask` starts a **new chat** without a screen (`useQuickAsk`, `QUICK_ASK_DEFAULTS`: Claude, default mode and model, no
project) and adds its card; `answer` answers a pending question (`useIslandChat`). Both first wait up to 15 s for the
computer (`reachComputer`), finish with `completeAction(id, { ok, message })`, and are handled once (`claimAction`). A
message that could not be sent becomes `pendingDraft`. Links can never `ask`, `answer` or `stop`.
The routes `src/app/island/[action].tsx` and `src/app/island/run/[id].tsx` dispatch the same actions and immediately
`router.back()` / `router.replace("/")`, so `tesseract://island/*` never leaves a blank screen.

### In-app island

The capsule is the floating chat button. It opens the [floating chat](floating-chat.md), which replaced the island panel;
`useFloatingChatStore` holds whether it is open.

### Store contract (`useIslandStore`)

| Field | Meaning |
| --- | --- |
| `pendingDraft: AttachDraft \| null` | `{ text, files: PickedFile[], source: "capture" \| "share" }` waiting for the next focused composer |
| `sharedItems: SharedItem[]` | items taken from the native inbox but not yet attached (the capsule shows the count) |
| `captureOpen`, `captureSeed` | capture sheet visibility and optional seed (shared images to crop, text and files to carry along) |
| `attachOpen`, `stagedDraft` | attach-target sheet visibility and the draft it previews |

Actions: `openCapture(seed?)`, `closeCapture`, `openAttach(draft)`, `closeAttach`,
`queueSharedItems`, `takeSharedItems`, `setPendingDraft`, `takePendingDraft`, `reset`.

### Draft injection

`useChatComposer` calls `useDraftInjection({ setText, add })`: when the screen is focused and `pendingDraft` is set,
it takes the draft once, appends its text to the input and adds its files via `attachments.add(files, source)`.
`AttachSource` gained `"capture" | "share"` (`PickerSource` is the menu subset; `ATTACH_OPTIONS` is unchanged).

### Capture flow

Source step: **This screen** (`captureScreen("app")` after hiding the sheet for a frame), **Whole screen** (only when
`canCaptureScreen("screen")`), **Latest screenshot** (photo library, single image), **Clipboard** (image via the
attachments clipboard service, else `getStringAsync` text). Crop step: pan to move, four corner pans to resize
(`utils/crop.ts`, worklets), **Use image** → `cropImage` (skipped when the box covers the whole image), **Grab text** →
crop + `recognizeText` → editable confirm step, **Skip crop**. Then the attach-target sheet: **New chat** (Home
composer), a project (`nav.newAgentRun(projectId)`) or a recent chat (`/chats/[id]`).

### Tests

`tests/unit/island/`: `state.test.ts`, `crop.test.ts`, `island-store.test.ts`, `island-host.test.tsx`. The native
module is mapped to `tests/mocks/tesseract-island.ts` (`__emitAction`, `__emitSharedItems`, `__queueActions`, `__reset`).
