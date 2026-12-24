@AGENTS.md

# Desktop app: Electron only

- The desktop app is `apps/electron` (Electron). All desktop work goes there.
- The old GTK app (`apps/desktop`) has been removed from the repo. Do not recreate it; GTK mentions in `docs/` are history (the Electron app was ported from it).
- "Desktop app", "build/install the desktop app" and similar always mean the Electron app. On this Linux machine it is installed as `~/Applications/Tesseract.AppImage` (built with `bun run electron:dist`).
- When installing a new desktop update, remove the old one: don't leave a `Tesseract.AppImage.bak` in `~/Applications`. Delete the old AppImage together with its `appimagekit_*-Tesseract.desktop` launcher in `~/.local/share/applications` and its `appimagekit_*_tesseract-desktop.png` icons in `~/.local/share/icons/hicolor`. Only one Tesseract install should remain.

# Do not run the applications

- Never start, restart, or kill the mobile app or the Expo dev server yourself. The user already has it running, and it picks up changes automatically.
- Only run an app (mobile, controller, desktop) when the user explicitly asks for it in their message.
- To check your work, use `bun run typecheck` and `bun run test`, then tell the user to reload the app on the device.

# iOS builds: Xcode on the remote Mac, not EAS

- Build iOS `development` and `preview` with `scripts/ios-build.sh <development|preview> [--install]`, and upload to TestFlight with `scripts/ios-build.sh production`. Do not use `eas build` for them: it runs into the EAS build limits.
- Only when the user asks for a build; `--install` (puts it on their iPhone) only when they ask for that too. Details: `docs/runbooks/mobile-updates.md`.

# Private details stay out of the repo

- This repo is public. Never commit real project or client names, tailnet names, IP addresses, host names, account names, home paths, pairing QR codes or screenshots of a real workspace.
- In fixtures, tests and docs use the existing placeholders: `northwind`, `retail-app`, `store-production`, `tail1234.ts.net`, `100.64.0.x`, `workstation`, `/home/me/...`.

# EAS (mobile OTA updates and builds)

- The EAS account, its login command and token path are in `CLAUDE.local.md` (not committed).
- `eas.json` needs `eas-cli` >= 20.2.0; without updating a global install, run `npx -y eas-cli@latest <args>` with `EXPO_TOKEN` set.
- Preview OTA, from `apps/mobile`: `APP_VARIANT=production <eas> update --channel preview --environment preview --message "<summary>" --non-interactive`. Only when the user asks.
