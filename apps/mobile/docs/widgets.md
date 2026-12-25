# Home and lock screen widgets

| Widget | Small | Wide | Tall | Lock screen (iOS) |
| --- | --- | --- | --- | --- |
| Progress | the task that needs you, else the newest | running agents, builds and commands | more tasks, then recent chats | rectangular, inline |
| Chat | New chat | New chat, photo / camera / file / voice, two recent chats | more recent chats | circular |
| Overview | Claude session limit | Claude session and week, CPU, memory, disk | the same as tiles, plus tokens per day and an hour of CPU load | circular, rectangular |

Without a Claude subscription the limits give way to tokens and sessions. With several accounts the one closest to a limit is shown.

## Data flow

`src/features/widgets/` builds one `WidgetSnapshot` (`modules/tesseract-island/src/types.ts`) for the active computer and hands it to
`setWidgetSnapshot(json)`. The native side stores it and redraws; it never talks to the computer itself.

- `WidgetBridge` (mounted in `components/deferred-hosts`, paired only) writes a changed snapshot at most every 10 s, and the latest
  one when the app goes to the background. Unpairing the last computer empties the widgets (`useWidgetReset`).
- **The widgets are only as fresh as the app.** 15 minutes after the last write the header says "As of <time>" instead of what runs.
  Limits drop to 0 % by themselves when their window resets.
- The snapshot carries the palettes of the app's light and dark theme. They differ only while Appearance follows the system.
- The palettes include the theme's hues. On iOS each kind of task, limit and gauge has its own pair (`WidgetTint`, `WidgetData.swift`), used for
  badges, bars and the background wash. Tinted and clear Home Screens drop the colors, so gradient fills turn translucent there. Android ignores them.
- Labels are formatted in JS; the native side only formats what depends on the time.

## Native side

| Path | Purpose |
| --- | --- |
| `targets/island/Widget*.swift`, `ProgressWidget.swift`, `ChatWidget.swift`, `OverviewWidget.swift` | SwiftUI widgets; the snapshot is in the app group under `widgets.snapshot` |
| `modules/tesseract-island/android/…/island/widgets/` | Android widgets |

Android widgets cannot use custom fonts, so `WidgetCanvas` draws the card as a bitmap with Inter (the files in `targets/island/fonts`)
and Phosphor icons, and transparent views on top take the taps. The bitmaps are scaled down when all sizes together would exceed what
the system allows per widget. `res/drawable-nodpi/widget_preview_*` are the pictures in the widget picker.

Taps open `tesseract://island/run/<id>`, `tesseract://island/chat?attach=…`, `tesseract://chats/<id>`, `tesseract://sandbox/builds/<id>`,
`tesseract://sandbox/terminal/<id>`, `tesseract://analytics` or `tesseract://machine`.

Changing any of the native files changes the runtime version and needs a new build.
