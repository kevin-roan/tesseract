#!/usr/bin/env bash
# Fake `flutter run --machine` for the host-run integration tests.
# Records argv (one per line), DISPLAY/GDK_BACKEND/cwd and its pids to $FAKE_FLUTTER_OUT, then speaks a tiny machine protocol.
out="${FAKE_FLUTTER_OUT:?FAKE_FLUTTER_OUT is required}"
mkdir -p "$out"
printf '%s\n' "$@" > "$out/argv"
printf 'DISPLAY=%s\nGDK_BACKEND=%s\nWAYLAND_DISPLAY=%s\nCWD=%s\nTOKEN=%s\n' "${DISPLAY-}" "${GDK_BACKEND-}" "${WAYLAND_DISPLAY-}" "$PWD" "${TESSERACT_HOST_SHELL_TOKEN-}" > "$out/env"
echo "$$" > "$out/pid"
if [ -n "${FAKE_FLUTTER_IGNORE_TERM-}" ]; then trap '' TERM; fi
sleep 300 &
echo "$!" > "$out/child"
# a log line that echoes the argv, like flutter's own "Launching ..." line
echo "Launching with: $*"
echo "warning: something on stderr" >&2
echo '[{"event":"app.started","params":{"appId":"fake-app"}}]'
if [ -n "${FAKE_FLUTTER_FAIL-}" ]; then echo "Error: boom" >&2; kill "$!" 2>/dev/null; exit 3; fi
if [ -n "${FAKE_FLUTTER_IGNORE_TERM-}" ]; then
  while true; do wait; done
fi
# machine protocol on stdin: answer app.restart (fullRestart in params) with a result, or an error when asked to
while IFS= read -r line; do
  printf '%s\n' "$line" >> "$out/stdin"
  id="$(printf '%s' "$line" | sed -n 's/.*"id":\([0-9][0-9]*\).*/\1/p')"
  case "$line" in
    *app.restart*)
      if [ -n "${FAKE_FLUTTER_RESTART_ERROR-}" ]; then echo "[{\"id\":$id,\"error\":\"restart refused\"}]"
      else echo "[{\"id\":$id,\"result\":{\"code\":0}}]"; fi ;;
  esac
done
wait
