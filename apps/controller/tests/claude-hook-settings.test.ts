import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { restPaths, type Inbox } from "@tesseract/protocol";
import { CLAUDE_HOOK_EVENTS, claudeHookArgs, guardHookCommand, hostHookCommand } from "../src/services/claude-hook-settings";
import { selfCommand } from "../src/core/self-command";
import { makeTempDir, removeTempDirs, startTestController, TEST_TOKEN, waitFor, type TestController } from "./helpers";

let t: TestController | null = null;

afterEach(async () => {
  await t?.stop();
  t = null;
});
afterAll(removeTempDirs);

const base = { workspace: "/w s/it's", host: "127.0.0.1", port: 7702, tokenFile: "/w s/token" };

describe("claudeHookArgs", () => {
  test("adds nothing in the sandbox, where managed settings install the hooks", () => {
    expect(claudeHookArgs({ ...base, runtime: "sandbox" }, ["/bin/ctl"])).toEqual([]);
  });

  test("installs every inbox hook with --settings on the host", () => {
    const [flag, json] = claudeHookArgs({ ...base, runtime: "host" }, ["/bin/ctl"]);
    expect(flag).toBe("--settings");
    const settings = JSON.parse(json!) as { hooks: Record<string, Array<{ hooks: Array<{ type: string; command: string }> }>> };
    expect(Object.keys(settings.hooks).sort()).toEqual([...CLAUDE_HOOK_EVENTS].sort());
    for (const event of CLAUDE_HOOK_EVENTS) {
      expect(settings.hooks[event]?.[0]?.hooks[0]).toMatchObject({ type: "command", command: hostHookCommand(base, ["/bin/ctl"]) });
    }
  });

  test("a confidential project gets the PreToolUse guard on both runtimes", () => {
    type Settings = { hooks: Record<string, Array<{ matcher?: string; hooks: Array<{ command: string }> }>> };
    const sandbox = JSON.parse(claudeHookArgs({ ...base, runtime: "sandbox" }, ["/bin/ctl"], "morning-cat")[1]!) as Settings;
    expect(Object.keys(sandbox.hooks)).toEqual(["PreToolUse"]);
    expect(sandbox.hooks.PreToolUse?.[0]).toMatchObject({ matcher: "*", hooks: [{ command: "'/bin/ctl' 'guard' '--as' 'morning-cat'" }] });
    const host = JSON.parse(claudeHookArgs({ ...base, runtime: "host" }, ["/bin/ctl"], "morning-cat")[1]!) as Settings;
    expect(Object.keys(host.hooks).sort()).toEqual([...CLAUDE_HOOK_EVENTS, "PreToolUse"].sort());
    expect(guardHookCommand("morning-cat", ["/b in/ctl"])).toBe("'/b in/ctl' 'guard' '--as' 'morning-cat'");
  });

  test("quotes paths for the shell", () => {
    expect(hostHookCommand(base, ["/b in/ctl"])).toBe(
      "TESSERACT_WORKSPACE='/w s/it'\\''s' TESSERACT_HOST='127.0.0.1' TESSERACT_PORT='7702' TESSERACT_TOKEN_FILE='/w s/token' '/b in/ctl' hook",
    );
  });

  test("the hook command reaches the controller and adds an inbox item", async () => {
    t = await startTestController();
    const tokenFile = join(makeTempDir("hook token"), "token");
    writeFileSync(tokenFile, `${TEST_TOKEN}\n`);
    const port = Number(new URL(t.baseUrl).port);
    const command = hostHookCommand({ workspace: t.workspace, host: "127.0.0.1", port, tokenFile }, selfCommand());
    const { TESSERACT_TOKEN: _token, ...env } = process.env;
    const proc = Bun.spawn(["/bin/sh", "-c", command], { env, stdin: "pipe", stdout: "ignore", stderr: "ignore" });
    proc.stdin.write(JSON.stringify({ hook_event_name: "Notification", notification_type: "permission_prompt", session_id: "s1", message: "Allow Bash?" }));
    await proc.stdin.end();
    expect(await proc.exited).toBe(0);
    const inbox = await waitFor(async () => {
      const { body } = await t!.json<Inbox>("GET", restPaths.inbox());
      return body.items.length > 0 ? body : null;
    });
    expect(inbox.items[0]).toMatchObject({ kind: "permission", body: "Allow Bash?" });
  });
});
