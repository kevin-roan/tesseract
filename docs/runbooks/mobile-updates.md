# Mobile builds and over-the-air updates

How Tesseract's own app (`apps/mobile`) ships: iOS **builds**
with Xcode on the remote Mac, Android builds through EAS Build, and
JS-only changes as **updates** through EAS Update. Read this before
`eas update`, and whenever a published update does not reach the phone.

## Channels and variants

| EAS build profile | Channel | `APP_VARIANT` | Publish JS with |
|---|---|---|---|
| `development` | `development` | `development` | `bun run update:development --message "…"` |
| `preview` | `preview` | `production` | `bun run update:preview --message "…"` |
| `production` | `production` | `production` | `bun run update:production --message "…"` |

Run the scripts from `apps/mobile`. They pin `APP_VARIANT` and the EAS
environment. A bare `eas update` picks up `.env.development`, computes the
development fingerprint and never reaches preview or production builds.

## Runtime version (fingerprint)

`app.json` sets `runtimeVersion.policy` to `"fingerprint"`. The runtime version
is a hash of everything native in the project: native dependencies in
`package.json`, config plugins and their options in `app.json` /
`app.config.ts`, `plugins/`, `modules/`, `targets/`, and so on. It is computed
per platform, so iOS and Android get different values from the same commit.

An installed app only downloads updates published for **its own** runtime
version. When the fingerprint changes, every update published afterwards gets
a new runtime version, and the installed app no longer sees any of them.

This is deliberate: a JS bundle that imports a native module the binary does
not contain would crash on launch.

### What needs a new build

Anything that changes the fingerprint, for example:

- adding, removing or upgrading a package with native code (`expo-sharing`,
  `expo-*`, `react-native-*`)
- changing a config plugin entry or its options in `app.json`
  (e.g. the `expo-notifications` `icon`)
- editing `plugins/`, `modules/*/ios|android`, `targets/`
- changing the Expo SDK, app version-related native config, permissions,
  entitlements

Plain changes under `src/` and JS-only packages ship as an update.

### Check before publishing

```bash
cd apps/mobile
eas fingerprint:compare   # compares the local fingerprint with a build or update
eas build:list --channel preview --limit 3   # runtime version of recent builds
```

If the local fingerprint differs from the build installed on the phone, an
update will not reach it. Build instead:

```bash
scripts/ios-build.sh preview                    # iOS, from the repo root
eas build --profile preview --platform android  # Android, from apps/mobile
```

Install the new build. Updates published after it, with no further native
changes, reach it.

## iOS builds on the Mac

EAS limits how many builds we get, so iOS builds run
with `xcodebuild` on the remote Mac, started from this machine:

```bash
scripts/ios-build.sh preview              # dist/ios/tesseract-preview.ipa
scripts/ios-build.sh development          # dist/ios/tesseract-development.ipa
scripts/ios-build.sh preview --install    # also installs on the iPhone paired with the Mac
scripts/ios-build.sh production           # uploads to TestFlight, no .ipa here
IOS_CHANNEL=preview scripts/ios-build.sh production   # TestFlight build that takes preview updates
```

It builds the working tree, including uncommitted changes. The channel and env
come from the profile in `apps/mobile/eas.json`, so `eas update` reaches these
builds like it reaches EAS ones. The build prints its runtime
version; it must match the one `eas update` prints for iOS.

- **Settings** (Mac host, team, App Store Connect key, keychain password) are
  read from `~/.appstoreconnect/config.env`; `scripts/ios-build.sh --help`
  lists them.
- **Signing** is ad hoc (App Store for `production`) with the `TEAM_ID` team, which overrides
  `appleTeamId` in `app.json`. Ad hoc builds only
  install on devices registered with that team.
- **New bundle ids** must be registered by hand first, on the `TEAM_ID` team
  at developer.apple.com > Identifiers. Without that the archive fails with
  "Authentication failed: Make sure a bearer token was provided". The
  development app needs `com.kevinroan.tesseract.dev` (App Groups, Push
  Notifications, Sign in with Apple), `.dev.share` and `.dev.island` (App
  Groups), each assigned to `group.com.kevinroan.tesseract`.
- **iOS 27 launch crash**: iOS 27 kills apps built with Xcode 27 that do not use
  the UIScene life cycle (`EvaluateRuntimeIssueForNoSceneLifecycleAdoption` in
  the crash report), and Expo SDK 56 does not. The script records the iOS 26.4
  SDK in the app's executable, so iOS treats it like an EAS build. Remove
  that step once the app uses scenes.
- **On the Mac** everything is in `~/tesseract-build`: `repo/` (the synced
  copy), `logs/` (one log per step), `out/<profile>/` (the archive with its
  dSYMs, and the `.ipa`) and `DerivedData/`. The whole directory can be
  deleted; the next build recreates it.
- **Build number**: a timestamp, or for `production` the latest TestFlight
  build + 1.
- Builds share that directory, so a second one waits for the first.

## Push notifications on iOS

Inbox pushes go through Expo, which needs an APNs key of the `TEAM_ID` team for each bundle id. Builds made
on the Mac do not upload one, so add it once: `eas-northwind credentials --platform ios` from `apps/mobile`
(with `APP_VARIANT=development` for `com.kevinroan.tesseract.dev`), or expo.dev > the project > Credentials.
The Live Activity key works if it is not limited to Sandbox. No new app build is needed.

Without it nothing arrives and the controller logs `push rejected error=InvalidCredentials`.

## Is the phone on the update?

**Settings → About** in the app shows the release channel, runtime version,
whether it launched from the embedded bundle or a downloaded update, the
running update ID, and a **Check for updates** button.

Compare its **Runtime version** with the one `eas update` printed for that
platform:

- **Same runtime version, still old**: the update downloads in the background
  and applies on the next cold start. Tap **Check for updates**; once it has
  downloaded, the screen offers a restart button that applies it.
- **Different runtime version**: the update was published for a different
  native build. "This is the latest update for this channel and runtime" is
  correct from the app's side. Make a new build (above).
- **Different channel**: the build was made with another profile. Publish to
  the channel shown on the About screen.

## Known issue: tracked Gradle output in `modules/`

`modules/tesseract-island/android/build/` (about 1,670 `.dex` and `results.bin`
files) is committed. Every local Gradle build rewrites it, which can change the
Android fingerprint without any real native change, so Android updates stop
matching the installed build. Fix by ignoring and untracking it:

```bash
echo 'apps/mobile/modules/*/android/build/' >> .gitignore
git rm -r --cached apps/mobile/modules/tesseract-island/android/build
```
