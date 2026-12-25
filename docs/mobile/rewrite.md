# Mobile app rewrite

Port of the desktop app (`apps/electron`) to the phone. The data layer stays (`features/*/{api,store,services,types}`,
`packages/client`, stream/query/mutation hooks). Every screen, shared component, theme value and animation is redone.

## Rules

- No new native modules, config plugins or `app.json` changes: the installed dev client must keep running it.
- `CODING.md`: no unnecessary comments, no constants in UI files, reusable components, logic in hooks.
- Deep-link paths stay (`pair`, `host/*`, `sandbox/*`, `chats/*`, `island/*`, `inbox`, `settings/*`). Tabs change.
- Keep existing `testID`s where the same control still exists; update or delete tests together with the UI they cover.
- Say "computer" / "machine" in copy. "Sandbox" only when `runtime === "sandbox"`.

## Look

Desktop graphite tokens from `docs/electron/spec/theme.md` (`graphite`, `graphiteLight`; default dark): Inter, Geist Mono,
15px body on phone, flat surfaces, hairline borders, 6-12 radii, accent `#5E6AD2`. No glass, 3D, Skia decoration, dot
grids, gradients or display faces. Phosphor icons at regular weight. 44/48dp touch targets. Project tints as on desktop.
References: `docs/electron/reference/*.png`.

## Motion

| Token | ms | Use |
|---|---|---|
| press | 80 | press feedback |
| fast | 120 | fades, tab and state changes |
| normal | 180 | list changes, screen push |
| slow | 240 | sheets |

Ease-out `cubic-bezier(0.16, 1, 0.3, 1)`; opacity and transform only, on the UI thread; nothing loops except live
indicators; no staggered entrances on lists; instant under reduced motion. Haptic on press where it exists today.

## Launch

On a cold start the launch intro (`src/features/launch-intro`) covers the app for about 1.8 s: embers gather into the
wordmark, then it fades out. The app loads underneath, a tap skips it, and reduced motion and web never show it. Native splash hides with a ≤150 ms fade on the first frame after the paired machines
are hydrated. At most 6 font faces; a missing font never blocks the first frame. Island, notifier and update prompt
mount after first interaction-idle.

## Navigation

Bottom tab bar (52dp, flat, hairline, no floating pill), four tabs. Switching is instant and keeps state.

| Tab | Route | Desktop page |
|---|---|---|
| Chats | `(tabs)/index` | Agents: conversations grouped/filtered/searched; docked composer with project picker |
| Projects | `(tabs)/projects` | Projects: All / Active / Idle pills, cards |
| Issues | `(tabs)/issues` | Issues of every project: grouped by status, filter, new |
| Machine | `(tabs)/machine` | Overview + Processes + entry rows: files, terminals (`sandbox/terminals`), analytics, devices, display (sandbox only), settings |

Every tab header: machine switcher (name + status dot → sheet: switch, connect the other computers on the network, add, rename, remove) on the left, at most two
actions on the right. Detail screens push with a compact header (back, title, subtitle, actions).

## Direct access

ADR 0015. `runtime === "host"`: hide display, sync, linked emulator. New project sheet: **Open folder** (folder browser
over `client.hostFolders`), **Clone**, **Create**. Onboarding is one screen: what to run on the computer, scan, or manual.

## Ownership

Shared kit in `src/components/ui/<name>/index.tsx`; screens import only from there, from their feature and from
`components/{markdown,log-view,web-surface}`. Old `src/components/*` are deleted once unused.
