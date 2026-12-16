#!/usr/bin/env bash
# Builds the embedded tailnet library (native/tailnet) for the Expo module before the native build:
#   android -> modules/tesseract-tailnet/android/libs/tailnet.aar
#   ios     -> modules/tesseract-tailnet/ios/Tailnet.xcframework
# Runs as the `eas-build-pre-install` hook (before npm install and pod install, so the podspec and Gradle see the
# artifact), picking the platform from EAS_BUILD_PLATFORM. Locally: bun run build:tailnet <android|ios>.
# Skips when the artifact already exists (TESSERACT_TAILNET_REBUILD=1 forces a rebuild) or TESSERACT_TAILNET_SKIP=1.
# Installs the pinned Go toolchain (checksum-verified) when the installed Go is older than go.mod asks for.
# Plain bash 3.2: EAS macOS workers run the system bash.
set -euo pipefail

readonly GO_VERSION=1.27.4
readonly GO_DOWNLOAD_BASE=https://go.dev/dl

MOBILE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$MOBILE_DIR/../.." && pwd)"
readonly MOBILE_DIR REPO_ROOT
readonly NATIVE_SCRIPTS="$REPO_ROOT/native/tailnet/scripts"
readonly MODULE_DIR="$MOBILE_DIR/modules/tesseract-tailnet"

log() {
  printf 'eas-build-tailnet: %s\n' "$*" >&2
}

die() {
  log "$*"
  exit 1
}

platform="${1:-${EAS_BUILD_PLATFORM:-}}"
case "$platform" in
  android) artifact="$MODULE_DIR/android/libs/tailnet.aar" ;;
  ios) artifact="$MODULE_DIR/ios/Tailnet.xcframework/Info.plist" ;;
  *) die "usage: eas-build-tailnet.sh <android|ios> (or set EAS_BUILD_PLATFORM)" ;;
esac

if [[ "${TESSERACT_TAILNET_SKIP:-}" == 1 ]]; then
  log "TESSERACT_TAILNET_SKIP=1: not building the $platform tailnet library"
  exit 0
fi
if [[ -e "$artifact" && "${TESSERACT_TAILNET_REBUILD:-}" != 1 ]]; then
  log "${artifact#"$REPO_ROOT/"} exists; skipping (TESSERACT_TAILNET_REBUILD=1 rebuilds)"
  exit 0
fi

required_go() {
  sed -n 's/^go \([0-9.]*\)$/\1/p' "$REPO_ROOT/native/tailnet/go.mod"
}

# version_at_least HAVE WANT: dotted numeric versions.
version_at_least() {
  local IFS=. i
  local -a have want
  read -r -a have <<< "$1"
  read -r -a want <<< "$2"
  for i in 0 1 2; do
    if ((${have[i]:-0} != ${want[i]:-0})); then
      ((${have[i]:-0} > ${want[i]:-0}))
      return
    fi
  done
}

go_is_recent() {
  local have want
  command -v go >/dev/null 2>&1 || return 1
  have="$(GOTOOLCHAIN=local go env GOVERSION 2>/dev/null | sed 's/^go//; s/[^0-9.].*$//')"
  want="$(required_go)"
  [[ -n "$have" && -n "$want" ]] || return 1
  version_at_least "$have" "$want"
}

go_sha256() {
  case "$1" in
    linux-amd64) echo 7226736c2339719cda28fbf3a54d71aa63bcefe376e98cef00034268dab24840 ;;
    linux-arm64) echo 3392582988a273a87ab5043ee1b2c9c17a2c3c00580bf9326c47a2e0aaaeac92 ;;
    darwin-amd64) echo 2b799377704ef12db39bd254995d5c348c9cc8d86562ca817724390e56c38f43 ;;
    darwin-arm64) echo 91a44a2b8a716600ad94a4f143e156116620db8828086a6e3602291be9bd0bb4 ;;
    *) return 1 ;;
  esac
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}

install_go() {
  local os arch expected dir archive
  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) die "unsupported OS $(uname -s)" ;;
  esac
  case "$(uname -m)" in
    x86_64 | amd64) arch=amd64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) die "unsupported CPU $(uname -m)" ;;
  esac
  expected="$(go_sha256 "$os-$arch")" || die "no pinned Go checksum for $os-$arch"
  dir="${TESSERACT_GO_DIR:-${HOME}/.cache/tesseract-go/go${GO_VERSION}}"
  if [[ ! -x "$dir/go/bin/go" ]]; then
    archive="$(mktemp "${TMPDIR:-/tmp}/go${GO_VERSION}.XXXXXX")"
    log "downloading Go $GO_VERSION ($os-$arch)"
    curl -fsSL --retry 3 -o "$archive" "$GO_DOWNLOAD_BASE/go${GO_VERSION}.${os}-${arch}.tar.gz" || return 1
    [[ "$(sha256_of "$archive")" == "$expected" ]] || die "Go archive checksum mismatch (expected $expected)"
    mkdir -p "$dir" && tar -xzf "$archive" -C "$dir" || return 1
    rm -f "$archive"
  fi
  export PATH="$dir/go/bin:$PATH"
}

# Runs in `if !`, where errexit is off, so every step returns explicitly.
build() {
  go_is_recent || install_go || return 1
  export GOTOOLCHAIN=local
  log "using $(go version)"
  "$NATIVE_SCRIPTS/build-$platform.sh" || return 1
  [[ -e "$artifact" ]] || { log "the build finished without ${artifact#"$REPO_ROOT/"}"; return 1; }
}

if ! (build); then
  if [[ "${EAS_BUILD_PROFILE:-}" == development || "${APP_VARIANT:-}" == development ]]; then
    log "warning: the $platform tailnet library did not build; this development build runs without the Tesseract Network"
    exit 0
  fi
  die "the $platform tailnet library did not build; the Tesseract Network is required in this build"
fi
