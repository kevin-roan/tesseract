#!/bin/zsh
# Runs ON THE MAC, called over SSH by scripts/ios-build.sh: archives apps/mobile with xcodebuild, then exports
# an ad hoc .ipa to <remote dir>/out/<profile>/tesseract.ipa, or uploads to TestFlight for the production profile.
# The Xcode window is never opened.
#
# Usage: ios-build-remote.sh <profile> <team-id> <build-number> <asc-key-id> <asc-issuer-id> [channel]
# stdin: the login keychain password (may be empty).
set -euo pipefail

PROFILE=$1 TEAM_ID=$2 BUILD_NUMBER=$3 ASC_KEY_ID=$4 ASC_ISSUER_ID=$5
REPO=${0:A:h:h}
WORK=${REPO:h}
MOBILE=$REPO/apps/mobile
OUT=$WORK/out/$PROFILE
LOGS=$WORK/logs
export PATH=$HOME/.bun/bin:/opt/homebrew/bin:$PATH LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 CI=1
mkdir -p "$OUT" "$LOGS"

step() { print -r -- "==> [$(date +%H:%M:%S)] $*"; }
# logged NAME CMD...: output goes to logs/<profile>-NAME.log; on failure, print what matters from it.
logged() {
  local log=$LOGS/$PROFILE-$1.log; shift
  "$@" > "$log" 2>&1 < /dev/null && return 0
  grep -E '^(fatal )?error:|^/[^ ]+: (fatal )?error:|emitted errors|^Command .* failed|(ARCHIVE|EXPORT) FAILED' "$log" | sort -u | head -40 >&2 || true
  tail -n 30 "$log" >&2
  print -r -- "Failed. Full log on the Mac: $log" >&2
  return 1
}

KC_PW=
IFS= read -r KC_PW || true
if [[ -n $KC_PW ]]; then
  KC=$HOME/Library/Keychains/login.keychain-db
  security unlock-keychain -p "$KC_PW" "$KC"
  security set-keychain-settings -t 7200 -l "$KC"
fi
unset KC_PW

# expo-updates only leaves the generated ios/ out of the runtime version when git says it is ignored.
[[ -d $REPO/.git ]] || git init -q "$REPO"

# The profile's env and channel, as EAS would apply them.
eval "$(node -e '
  const p = require(process.argv[1]).build[process.argv[2]];
  const q = (v) => "\x27" + String(v).replaceAll("\x27", "\x27\\\x27\x27") + "\x27";
  for (const [k, v] of Object.entries(p.env ?? {})) console.log(`export ${k}=${q(v)}`);
  console.log(`CHANNEL=${q(p.channel)} CONFIGURATION=${p.developmentClient ? "Debug" : "Release"}`);
' "$MOBILE/eas.json" "$PROFILE")"
CHANNEL=${6:-$CHANNEL}
export TESSERACT_TAILNET_REQUIRED=1

build_tailnet() {
  local stamp=$WORK/tailnet.sha sum
  sum=$(cd "$REPO/native/tailnet" && find . -type f -print0 | sort -z | xargs -0 shasum | shasum | cut -d' ' -f1)
  [[ -f $stamp && $(<"$stamp") == "$sum" ]] || export TESSERACT_TAILNET_REBUILD=1
  # Chained: errexit is off inside logged, and a development build exits 0 when the library fails.
  bash "$MOBILE/scripts/eas-build-tailnet.sh" ios &&
    [[ -e $MOBILE/modules/tesseract-tailnet/ios/Tailnet.xcframework/Info.plist ]] &&
    print -r -- "$sum" > "$stamp"
}

step "Installing packages, building the tailnet library"
cd "$REPO"
logged tailnet build_tailnet &
tailnet=$!
logged install bun install --frozen-lockfile
wait $tailnet

step "Generating the Xcode project (APP_VARIANT=$APP_VARIANT)"
cd "$MOBILE"
logged prebuild bunx expo prebuild --platform ios --clean --no-install
WORKSPACE_NAME=$(basename ios/*.xcodeproj .xcodeproj)

PLIST=ios/$WORKSPACE_NAME/Supporting/Expo.plist
/usr/libexec/PlistBuddy -c 'Delete :EXUpdatesRequestHeaders' "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c 'Add :EXUpdatesRequestHeaders dict' \
  -c "Add :EXUpdatesRequestHeaders:expo-channel-name string $CHANNEL" "$PLIST"
# The extensions take the build number from CURRENT_PROJECT_VERSION below. Leave targets/ alone: it is fingerprinted.
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $BUILD_NUMBER" "ios/$WORKSPACE_NAME/Info.plist"

# Xcode 27 refuses targets below iOS 15, which some pods still ask for. Done here and not in a config plugin,
# because a plugin would change the runtime version.
ruby -i -pe '$_ += <<~RUBY.gsub(/^/, "    ") if /^\s*post_install do \|installer\|/
  installer.pods_project.targets.flat_map(&:build_configurations).each do |c|
    target = c.build_settings["IPHONEOS_DEPLOYMENT_TARGET"]
    c.build_settings["IPHONEOS_DEPLOYMENT_TARGET"] = "15.1" if target && Gem::Version.new(target) < Gem::Version.new("15.1")
  end
RUBY
' ios/Podfile
grep -q 'IPHONEOS_DEPLOYMENT_TARGET.*15.1' ios/Podfile

step "Installing pods"
(cd ios && logged pods pod install)

# Normally built by a script phase inside the archive, but on Xcode 27 it prints a harmless "error:" line that fails the
# whole archive. Built here first, the script phase finds it up to date.
step "Building ExpoModulesJSI"
logged jsi env PODS_ROOT="$MOBILE/ios/Pods" PLATFORM_NAME=iphoneos \
  bash "$REPO/node_modules/expo-modules-jsi/apple/scripts/build-xcframework.sh"

AUTH=(-allowProvisioningUpdates
  -authenticationKeyPath "$HOME/.appstoreconnect/private_keys/AuthKey_$ASC_KEY_ID.p8"
  -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
ARCHIVE=$OUT/tesseract.xcarchive
rm -rf "$ARCHIVE" "$OUT/export" "$OUT/tesseract.ipa"

step "Archiving ($CONFIGURATION, channel $CHANNEL, build $BUILD_NUMBER)"
logged archive xcodebuild archive \
  -workspace "ios/$WORKSPACE_NAME.xcworkspace" -scheme "$WORKSPACE_NAME" -configuration "$CONFIGURATION" \
  -destination 'generic/platform=iOS' -archivePath "$ARCHIVE" -derivedDataPath "$WORK/DerivedData" \
  "${AUTH[@]}" DEVELOPMENT_TEAM="$TEAM_ID" CODE_SIGN_STYLE=Automatic CURRENT_PROJECT_VERSION="$BUILD_NUMBER"

# iOS 27 kills apps linked with the iOS 27 SDK at launch unless they use the UIScene life cycle, which Expo SDK 56 does
# not. iOS goes by the SDK recorded in the main executable, so record the one EAS's Xcode 26 uses.
# Remove this once the app uses scenes (Expo SDK 57+).
record_sdk_26() {
  local app=$1 exe=$1/$(basename "$1" .app) minos cert
  minos=$(vtool -show-build "$exe" | awk '/minos/ {print $2; exit}') &&
    cert=$(cd "$OUT" && codesign -d --extract-certificates=signer "$app" &&
      openssl x509 -inform DER -in signer0 -noout -fingerprint -sha1 | sed 's/.*=//; s/://g') &&
    vtool -set-build-version ios "$minos" 26.4 -replace -output "$exe.new" "$exe" &&
    chmod 755 "$exe.new" && mv "$exe.new" "$exe" && rm -f "$OUT"/signer* &&
    codesign -f -s "$cert" --preserve-metadata=entitlements,identifier,flags,runtime "$app" &&
    codesign --verify --deep --strict "$app"
}
step "Recording the iOS 26 SDK"
APP=$(echo "$ARCHIVE"/Products/Applications/*.app)
logged sdk record_sdk_26 "$APP"
[[ $(vtool -show-build "$APP/$(basename "$APP" .app)" | awk '/sdk/ {print $2; exit}') == 26.4 ]]

step "Runtime version: $(cat "$ARCHIVE"/Products/Applications/*.app/EXUpdates.bundle/fingerprint)"

METHOD=release-testing DESTINATION=export
[[ $PROFILE == production ]] && METHOD=app-store-connect DESTINATION=upload
cat > "$OUT/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>$METHOD</string>
  <key>destination</key><string>$DESTINATION</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>teamID</key><string>$TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
</dict>
</plist>
PLIST

step "Signing ($METHOD, $DESTINATION)"
logged export xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportOptionsPlist "$OUT/ExportOptions.plist" \
  -exportPath "$OUT/export" "${AUTH[@]}"
[[ $DESTINATION == upload ]] || mv "$OUT"/export/*.ipa "$OUT/tesseract.ipa"
