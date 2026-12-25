#!/usr/bin/env bash
# Stand-in for `claude -p --output-format stream-json --verbose ...` with the
# prompt on stdin. The prompt selects the scenario: "slow…" waits to be
# cancelled, "fail…" exits without a result, "leak…" leaves a background
# process running after its result, "linger…" answers and then waits on a background shell,
# "ask…" asks two questions and repeats the reply it gets, "write…" asks to use a tool,
# "notice…" first replays a queued background-task notice as its own turn (as a resumed chat does),
# "agents…" answers while a background agent works, then takes another turn once it reports back.
set -u

if [[ "${1:-}" == "--version" ]]; then
  echo "9.9.9 (Claude Code)"
  exit 0
fi

# Runs get one stream-json user message and keep stdin open; other calls get plain text.
if [[ " $* " == *" --input-format stream-json "* ]]; then
  IFS= read -r line
  prompt="${line#*\"content\":\"}"
  [[ "$line" == *'"content":['* ]] && prompt="brain ${line#*\"text\":\"}"
  prompt="${prompt%\"\}\}}"
  prompt="${prompt//\\n/$'\n'}"
else
  prompt="$(cat)"
fi

if [[ " $* " == *" --no-session-persistence "* ]]; then
  # Run title call: "untitled…" prompts get no title. Speech scripts get markdown to clean, and none for a "mute" reply.
  # Brain summaries fail for a chat that says "forgetful".
  case "$prompt" in
    *"<chat>"*forgetful*) printf '%s\n' '{"type":"result","is_error":true,"result":"no"}' ;;
    *"<current_context>"*) printf '%s\n' '{"type":"result","is_error":false,"result":"Title: Other name\nSummary: Updated notes.\n\n## Working on\nThe login flow, second version."}' ;;
    *"<chat>"*) printf '%s\n' '{"type":"result","is_error":false,"result":"Title: Login flow\nSummary: The login flow of the mobile app.\n\n## Working on\nThe login flow."}' ;;
    *"<reply>"*mute*) printf '%s\n' '{"type":"result","is_error":true,"result":"no"}' ;;
    *"<reply>"*) printf '%s\n' '{"type":"result","is_error":false,"result":"The **build**\n\npasses `now`."}' ;;
    untitled*) printf '%s\n' '{"type":"result","is_error":false,"result":""}' ;;
    *) printf '%s\n' '{"type":"result","is_error":false,"result":"\"Fake title for '"${#prompt}"' chars.\""}' ;;
  esac
  exit 0
fi
session="sess-fake-123"
[[ " $* " == *" --fork-session "* ]] && session="sess-fork-$$"
args="$*"
args="${args//\"/}"
args="${args//\\/}"
args="${args//$'\n'/ }"

emit() { printf '%s\n' "$1"; }

emit '{"type":"system","subtype":"init","session_id":"'"$session"'","cwd":"'"$PWD"'","model":"claude-test","tools":["Bash"]}'
emit '{"type":"assistant","message":{"content":[{"type":"text","text":"args: '"${args:0:4000}"'"}]},"session_id":"'"$session"'"}'

case "$prompt" in
  ask*)
    emit '{"type":"control_request","request_id":"req-1","request":{"subtype":"can_use_tool","tool_name":"AskUserQuestion","input":{"questions":[{"question":"Which project?","header":"Project","multiSelect":false,"options":[{"label":"Web apps","description":"Frontend"},{"label":"Systems"}]},{"question":"Which languages?","header":"Languages","multiSelect":true,"options":[{"label":"Go"},{"label":"Rust"}]}]}}}'
    IFS= read -r reply
    reply="${reply//\\/}"
    emit '{"type":"assistant","message":{"content":[{"type":"text","text":"reply: '"${reply//\"/\'}"'"}]},"session_id":"'"$session"'"}'
    # Claude only exits once stdin closes.
    emit '{"type":"result","subtype":"success","is_error":false,"duration_ms":10,"num_turns":2,"result":"Thanks","usage":{"input_tokens":3,"output_tokens":20},"session_id":"'"$session"'"}'
    cat > /dev/null
    exit 0
    ;;
  write*)
    emit '{"type":"control_request","request_id":"req-2","request":{"subtype":"can_use_tool","tool_name":"Write","input":{"file_path":"a.txt"}}}'
    IFS= read -r reply
    emit '{"type":"assistant","message":{"content":[{"type":"text","text":"reply: '"${reply//\"/\'}"'"}]},"session_id":"'"$session"'"}'
    emit '{"type":"result","subtype":"success","is_error":false,"duration_ms":10,"num_turns":1,"result":"Refused","usage":{"input_tokens":3,"output_tokens":20},"session_id":"'"$session"'"}'
    cat > /dev/null
    exit 0
    ;;
  slow*)
    emit '{"type":"assistant","message":{"content":[{"type":"text","text":"working slowly"}]},"session_id":"'"$session"'"}'
    sleep 60 &
    wait
    exit 0
    ;;
  fail*)
    echo "boom: simulated failure" >&2
    exit 3
    ;;
  linger*)
    # Like `claude -p` with a background Bash task: answers, then waits for the task before exiting.
    mkdir -p "${TMPDIR:-/tmp}/fake-claude-$$/tasks"
    sleep 30 > "${TMPDIR:-/tmp}/fake-claude-$$/tasks/bgserver1.output" &
    emit '{"type":"result","subtype":"success","is_error":false,"duration_ms":10,"num_turns":1,"result":"Server started","usage":{"input_tokens":3,"output_tokens":20},"session_id":"'"$session"'"}'
    wait
    exit 0
    ;;
  notice*)
    # The notice turn ends with a 0-turn result, then the prompt's turn starts with a new init.
    emit '{"type":"result","subtype":"success","is_error":false,"duration_ms":0,"num_turns":0,"result":"","usage":{"input_tokens":0,"output_tokens":0},"session_id":"'"$session"'"}'
    sleep 0.1
    emit '{"type":"system","subtype":"init","session_id":"'"$session"'","cwd":"'"$PWD"'","model":"claude-test","tools":["Bash"]}'
    sleep 0.5
    emit '{"type":"assistant","message":{"content":[{"type":"text","text":"the real answer"}]},"session_id":"'"$session"'"}'
    emit '{"type":"result","subtype":"success","is_error":false,"duration_ms":600,"num_turns":1,"result":"The real answer","usage":{"input_tokens":3,"output_tokens":20},"session_id":"'"$session"'"}'
    exit 0
    ;;
  agents*)
    emit '{"type":"system","subtype":"task_started","task_id":"agent-1","description":"Build the app","task_type":"local_agent","is_backgrounded":true,"session_id":"'"$session"'"}'
    emit '{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"agent-1","task_type":"local_agent"},{"task_id":"shell-1","task_type":"local_bash"}],"session_id":"'"$session"'"}'
    emit '{"type":"result","subtype":"success","is_error":false,"duration_ms":10,"num_turns":1,"result":"Waiting on the build agent","usage":{"input_tokens":3,"output_tokens":20},"session_id":"'"$session"'"}'
    # Longer than the grace a run gets after its result.
    sleep 3.5
    emit '{"type":"system","subtype":"task_notification","task_id":"agent-1","status":"completed","summary":"Built","session_id":"'"$session"'"}'
    emit '{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"shell-1","task_type":"local_bash"}],"session_id":"'"$session"'"}'
    emit '{"type":"system","subtype":"init","session_id":"'"$session"'","cwd":"'"$PWD"'","model":"claude-test","tools":["Bash"]}'
    emit '{"type":"assistant","message":{"content":[{"type":"text","text":"the build is done"}]},"session_id":"'"$session"'"}'
    emit '{"type":"result","subtype":"success","is_error":false,"duration_ms":10,"num_turns":1,"result":"The build is done","usage":{"input_tokens":3,"output_tokens":20},"session_id":"'"$session"'"}'
    exit 0
    ;;
  leak*)
    sleep 300 &
    emit '{"type":"assistant","message":{"content":[{"type":"text","text":"leftover='"$!"'"}]},"session_id":"'"$session"'"}'
    emit '{"type":"result","subtype":"success","is_error":false,"duration_ms":10,"num_turns":1,"result":"Started a server","usage":{"input_tokens":3,"output_tokens":20},"session_id":"'"$session"'"}'
    exit 0
    ;;
esac

emit '{"type":"assistant","message":{"content":[{"type":"text","text":"prompt length '"${#prompt}"'"}]},"session_id":"'"$session"'"}'
emit '{"type":"assistant","message":{"content":[{"type":"thinking","thinking":"hidden"},{"type":"tool_use","id":"toolu_1","name":"Bash","input":{"command":"ls -la","description":"List files"}}]},"session_id":"'"$session"'"}'
emit '{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"toolu_1","content":[{"type":"text","text":"file-a\nfile-b"}],"is_error":false}]},"session_id":"'"$session"'"}'
emit 'not json output from a hook'
printf '%s' '{"type":"assistant","message":{"content":[{"type":"text","text":"split '
sleep 0.2
printf '%s\n' 'line"}]},"session_id":"'"$session"'"}'
emit '{"type":"result","subtype":"success","is_error":false,"duration_ms":1234,"num_turns":2,"result":"All done","usage":{"input_tokens":12,"output_tokens":340,"cache_read_input_tokens":5600,"cache_creation_input_tokens":78},"session_id":"'"$session"'"}'
