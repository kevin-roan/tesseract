#!/usr/bin/env bash
# Stand-in for the Codex CLI: `--version`, `login status`, `debug models` and `exec` with the prompt on stdin.
# Signed in while CODEX_HOME has an `auth` file. FAKE_BROKEN makes it fail and print its key.
set -u

if [[ -n "${FAKE_BROKEN:-}" ]]; then
  echo "bad key ${CODEX_API_KEY:-}" >&2
  exit 3
fi

case "${1:-} ${2:-}" in
  "--version "*) echo "codex-cli 0.180.0"; exit 0 ;;
  "login status")
    if [[ -f "${CODEX_HOME:-/nonexistent}/auth" ]]; then echo "Logged in using ChatGPT"; exit 0; fi
    echo "Not logged in" >&2
    exit 1
    ;;
  "debug models")
    echo '{"models":[{"slug":"hidden","display_name":"Hidden","visibility":"hide","priority":0},{"slug":"gpt-b","display_name":"GPT B","visibility":"list","priority":2,"supported_reasoning_levels":[{"effort":"low"},{"effort":"high"}]},{"slug":"gpt-a","display_name":"GPT A","visibility":"list","priority":1,"supported_reasoning_levels":[{"effort":"high"},{"effort":"xhigh"}]}]}'
    exit 0
    ;;
esac

prompt="$(cat)"
prompt="${prompt//$'\n'/ }"
args="${*//\"/}"
thread="thread-1"
[[ "$*" == *" fork "* ]] && thread="thread-fork"
printf '{"type":"thread.started","thread_id":"%s"}\n' "$thread"
echo '{"type":"turn.started"}'
printf '{"type":"item.completed","item":{"id":"a","type":"agent_message","text":"args: %s"}}\n' "$args"
printf '{"type":"item.completed","item":{"id":"b","type":"agent_message","text":"home=%s key=%s run=%s prompt=%s"}}\n' "${CODEX_HOME:-}" "${CODEX_API_KEY:+set}" "${TESSERACT_AGENT_RUN_ID:+set}" "${prompt}"
if [[ "$prompt" == crash* ]]; then
  echo "crashed with ${CODEX_API_KEY:-}" >&2
  exit 2
fi
tokens=100
[[ "$*" == *" resume "* ]] && tokens=250
[[ "$*" == *" fork "* ]] && tokens=400
[[ "$*" == *" resume thread-fork "* ]] && tokens=600
printf '{"type":"turn.completed","usage":{"input_tokens":%s,"cached_input_tokens":40,"output_tokens":10}}\n' "$tokens"
