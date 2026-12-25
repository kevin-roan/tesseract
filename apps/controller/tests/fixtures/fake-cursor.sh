#!/usr/bin/env bash
# Stand-in for `cursor-agent -p --output-format stream-json`: replies with its arguments, in the chat of `--resume=<id>`.
set -u

[[ "${1:-}" == "--version" ]] && { echo "2026.07.23-test"; exit 0; }
cat > /dev/null
session="cursor-new"
for arg in "$@"; do [[ "$arg" == --resume=* ]] && session="${arg#--resume=}"; done
printf '{"type":"system","subtype":"init","session_id":"%s","model":"test"}\n' "$session"
printf '{"type":"assistant","session_id":"%s","message":{"content":[{"type":"text","text":"args: %s"}]}}\n' "$session" "$*"
printf '{"type":"result","subtype":"success","is_error":false,"session_id":"%s","result":"done"}\n' "$session"
