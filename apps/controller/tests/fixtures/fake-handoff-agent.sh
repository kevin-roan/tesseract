#!/usr/bin/env bash
# Stand-in for both `claude` and `agy`, depending on the name it is installed under. Saves what each run got to
# `<run id>.input` and `<run id>.args` next to itself. While `<name>.limited` exists, runs end on a usage limit
# before they have a session. `acp` copies sessions as `<id>-copy`; while `<name>.unforkable` or `<name>.stuck` exists it
# cannot, or never answers.
set -u

dir="$(dirname "$0")"
name="$(basename "$0")"
case "${1:-}" in
  --version) echo "9.9.9 (Claude Code)"; exit 0 ;;
  models) printf 'gemini-test\tGemini Test\n'; exit 0 ;;
  acp)
    capabilities='{"sessionCapabilities":{"fork":{}}}'
    [[ -e "$dir/$name.unforkable" ]] && capabilities='{"sessionCapabilities":{}}'
    IFS= read -r _
    printf '{"jsonrpc":"2.0","id":1,"result":{"agentCapabilities":%s}}\n' "$capabilities"
    IFS= read -r request || exit 0
    [[ -e "$dir/$name.stuck" ]] && exec sleep 60
    source="${request#*\"sessionId\":\"}"
    printf '{"jsonrpc":"2.0","method":"session/update","params":{}}\n'
    printf '{"jsonrpc":"2.0","id":2,"result":{"sessionId":"%s-copy"}}\n' "${source%%\"*}"
    exit 0
    ;;
esac

IFS= read -r line
run="${TESSERACT_AGENT_RUN_ID:-none}"
printf '%s' "$line" > "$dir/$run.input"
printf '%s\n' "$@" > "$dir/$run.args"

session="$name-$$"
previous=""
for arg in "$@"; do
  [[ "$previous" == "--resume" || "$previous" == "--conversation" ]] && session="$arg"
  previous="$arg"
done
limit="Usage limit reached, resets in 1h"

if [[ "$name" == claude ]]; then
  if [[ -e "$dir/$name.limited" ]]; then
    printf '{"type":"result","subtype":"success","is_error":true,"num_turns":1,"result":"%s"}\n' "$limit"
    exit 0
  fi
  printf '{"type":"system","subtype":"init","session_id":"%s","model":"claude-test"}\n' "$session"
  printf '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"Edit","input":{"file_path":"/src/%s.ts"}},{"type":"text","text":"reply of %s"}]},"session_id":"%s"}\n' "$run" "$run" "$session"
  printf '{"type":"result","subtype":"success","is_error":false,"num_turns":1,"result":"reply of %s","session_id":"%s"}\n' "$run" "$session"
  exit 0
fi

if [[ -e "$dir/$name.limited" ]]; then
  printf '{"event":"result","result":{"status":"ERROR","error":"%s"}}\n' "$limit"
  exit 0
fi
printf '{"event":"init","conversation_id":"%s","init":{"model":"gemini-test"}}\n' "$session"
printf '{"event":"step_update","step_update":{"step_index":1,"state":"DONE","step_type":"agent_response","text_delta":"reply of %s"}}\n' "$run"
printf '{"event":"result","conversation_id":"%s","result":{"status":"SUCCESS"}}\n' "$session"
