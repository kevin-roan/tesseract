#!/usr/bin/env bash
# Stand-in for `opencode run --format json ...` with the prompt on stdin, and
# for `opencode models`. A prompt starting with "fail" reports an error event.
set -u

if [[ "${1:-}" == "models" ]]; then
  printf '%s\n' "opencode/big-pickle" "anthropic/claude-sonnet-4-5"
  exit 0
fi

prompt="$(cat)"
session="ses_fake123"
for ((i = 1; i <= $#; i++)); do
  if [[ "${!i}" == "--session" ]]; then
    next=$((i + 1))
    session="${!next}"
  fi
done

event() { printf '{"type":"%s","timestamp":1,"sessionID":"%s","part":%s}\n' "$1" "$session" "$2"; }

event step_start '{"type":"step-start"}'
if [[ "$prompt" == fail* ]]; then
  printf '{"type":"error","timestamp":1,"sessionID":"%s","error":{"name":"UnknownError","data":{"message":"Model not found"}}}\n' "$session"
  exit 1
fi
event text "{\"type\":\"text\",\"text\":\"args: $*\"}"
event tool_use '{"type":"tool","tool":"bash","state":{"status":"completed","input":{"command":"ls"},"output":"a b"}}'
event step_finish '{"reason":"tool-calls","tokens":{"input":100,"output":10,"reasoning":0,"cache":{"read":0,"write":0}}}'
event text "{\"type\":\"text\",\"text\":\"prompt length ${#prompt}\"}"
event step_finish '{"reason":"stop","tokens":{"input":5,"output":5,"reasoning":0,"cache":{"read":80,"write":0}}}'
