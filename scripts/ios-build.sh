#!/usr/bin/env bash
# Builds the iOS app with Xcode on the remote Mac (no EAS build quota).
# docs/runbooks/mobile-updates.md (iOS builds on the Mac).
#
#   scripts/ios-build.sh <development|preview> [--install]
#   scripts/ios-build.sh production
#
# The profile's channel and env come from apps/mobile/eas.json. development and preview are signed ad hoc (only
# devices registered with the Apple team can install them) and copied to dist/ios/tesseract-<profile>.ipa;
# --install also installs them on the iPhone paired with the Mac. production is uploaded to TestFlight.
#
# Settings come from the environment, else ~/.appstoreconnect/config.env (ASC_CONFIG):
#   MAC_HOST, TEAM_ID, ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_FILE   required
#   MAC_KEYCHAIN_PASSWORD   unlocks the Mac's login keychain (codesign over SSH needs it)
#   BUILD_NUMBER            default: UTC timestamp; production: the latest TestFlight build + 1
#   REMOTE_DIR              default: tesseract-build, relative to the Mac's home
#   IOS_DEVICE              --install target (name or UDID); default: the only paired iPhone
#   IOS_CHANNEL             overrides the profile's update channel, e.g. a TestFlight build on preview
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
PROFILE= INSTALL=0
for arg in "$@"; do
  case $arg in
    development|preview|production) PROFILE=$arg ;;
    --install) INSTALL=1 ;;
    -h|--help) sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown argument: $arg" >&2; exit 64 ;;
  esac
done
[[ -n $PROFILE ]] || { echo "usage: $0 <development|preview|production> [--install]" >&2; exit 64; }
[[ $PROFILE != production || $INSTALL == 0 ]] || { echo "production goes to TestFlight; --install is not possible" >&2; exit 64; }

ASC_CONFIG=${ASC_CONFIG:-$HOME/.appstoreconnect/config.env}
if [[ -f $ASC_CONFIG ]]; then
  while IFS='=' read -r k v || [[ -n $k ]]; do
    [[ $k =~ ^[A-Z_]+$ && -z ${!k:-} ]] || continue
    v=${v#[\"\']}; v=${v%[\"\']}
    v=${v/#\$HOME/$HOME}
    printf -v "$k" '%s' "$v"
  done < "$ASC_CONFIG"
fi
: "${MAC_HOST:?set MAC_HOST=user@host}" "${TEAM_ID:?set TEAM_ID}"
: "${ASC_KEY_ID:?set ASC_KEY_ID}" "${ASC_ISSUER_ID:?set ASC_ISSUER_ID}" "${ASC_KEY_FILE:?set ASC_KEY_FILE}"

# Builds share one directory on the Mac.
exec 9> "${XDG_RUNTIME_DIR:-/tmp}/tesseract-ios-build.lock"
flock -n 9 || { echo "==> Waiting for another iOS build to finish"; flock 9; }

if [[ -z ${BUILD_NUMBER:-} && $PROFILE == production ]]; then
  # Not a timestamp: every later build of this version would have to be higher than it.
  BUILD_NUMBER=$(ASC_KEY_ID=$ASC_KEY_ID ASC_ISSUER_ID=$ASC_ISSUER_ID ASC_KEY_FILE=$ASC_KEY_FILE \
    node "$ROOT/scripts/next-testflight-build.mjs" "$ROOT/apps/mobile/eas.json")
fi
BUILD_NUMBER=${BUILD_NUMBER:-$(date -u +%Y%m%d%H%M)}
REMOTE_DIR=${REMOTE_DIR:-tesseract-build}
IOS_CHANNEL=${IOS_CHANNEL:-}
[[ $IOS_CHANNEL =~ ^[A-Za-z0-9._-]*$ ]] || { echo "Invalid IOS_CHANNEL: $IOS_CHANNEL" >&2; exit 64; }
SSH=(ssh -o ServerAliveInterval=30 "$MAC_HOST")

echo "==> Syncing to $MAC_HOST:$REMOTE_DIR"
"${SSH[@]}" "mkdir -p $REMOTE_DIR/repo ~/.appstoreconnect/private_keys && chmod 700 ~/.appstoreconnect/private_keys"
rsync -a --chmod=F600 "$ASC_KEY_FILE" "$MAC_HOST:.appstoreconnect/private_keys/AuthKey_$ASC_KEY_ID.p8"
# Send what git would (no secrets, node_modules or generated ios/). No rsync --delete: the Mac's rsync ignores
# .gitignore filters there and would wipe its caches. Instead, delete what the previous list had and this one lacks.
# The other workspaces only need their package.json, for the lockfile.
FILES=$(mktemp)
trap 'rm -f "$FILES"' EXIT
git -C "$ROOT" -c core.quotePath=false ls-files -co --exclude-standard -- . \
  ':!docs' ':!examples' ':!infra' ':!landing' ':!ios' ':!.claude' ':!apps/electron' |
  while IFS= read -r f; do [[ ! -e $ROOT/$f && ! -L $ROOT/$f ]] || printf '%s\n' "$f"; done | LC_ALL=C sort -u > "$FILES"
echo apps/electron/package.json >> "$FILES"
LC_ALL=C sort -u -o "$FILES" "$FILES"
rsync -az --files-from="$FILES" "$ROOT/" "$MAC_HOST:$REMOTE_DIR/repo/"
"${SSH[@]}" "cd $REMOTE_DIR && cat > files.new && touch files.txt && LC_ALL=C comm -23 files.txt files.new |
  while IFS= read -r f; do rm -f \"repo/\$f\"; done && mv files.new files.txt" < "$FILES"

# The keychain password goes over stdin to keep it off the command line. The unlock only holds for this SSH session.
printf '%s\n' "${MAC_KEYCHAIN_PASSWORD:-}" | "${SSH[@]}" \
  "zsh -l ~/$REMOTE_DIR/repo/scripts/ios-build-remote.sh $PROFILE $TEAM_ID $BUILD_NUMBER $ASC_KEY_ID $ASC_ISSUER_ID $IOS_CHANNEL"

if [[ $PROFILE == production ]]; then
  echo "==> Build $BUILD_NUMBER uploaded. It shows up in TestFlight once Apple has processed it."
  exit 0
fi

IPA=$ROOT/dist/ios/tesseract-$PROFILE.ipa
mkdir -p "$(dirname "$IPA")"
rsync -a "$MAC_HOST:$REMOTE_DIR/out/$PROFILE/tesseract.ipa" "$IPA"
echo "==> $IPA ($PROFILE, build $BUILD_NUMBER)"

if ((INSTALL)); then
  device=${IOS_DEVICE:-$("${SSH[@]}" 'f=$(mktemp) && xcrun devicectl list devices --json-output "$f" >/dev/null && cat "$f"; rm -f "$f"' | python3 -c '
import json, sys
phones = [d["hardwareProperties"]["udid"] for d in json.load(sys.stdin)["result"]["devices"]
          if d["hardwareProperties"].get("reality") == "physical" and d["hardwareProperties"].get("deviceType") == "iPhone"]
if len(phones) != 1: sys.exit(f"{len(phones)} iPhones are paired with the Mac; set IOS_DEVICE")
print(phones[0])')}
  "${SSH[@]}" "xcrun devicectl device install app --device $(printf %q "$device") $REMOTE_DIR/out/$PROFILE/tesseract.ipa"
fi
