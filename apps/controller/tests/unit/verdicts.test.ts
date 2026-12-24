import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import {
  createId,
  type AgentRun,
  type BuildJob,
  type ProcessInfo,
  type ProjectGitAction,
  type ServerEvent,
  type StartAgentRun,
  type Verdict,
  type VerdictAction,
} from "@tesseract/protocol";
import { sampleAgentRun, sampleBuild, sampleProcess } from "@tesseract/protocol/fixtures";
import { conflict, notFound } from "../../src/core/errors";
import { EventHub } from "../../src/core/events";
import { silentLogger } from "../../src/core/logger";
import { openDatabase } from "../../src/db/database";
import { Repositories } from "../../src/db/repositories";
import { InboxService } from "../../src/services/inbox";
import { commitMessage, VERDICT_RESTART_DETAIL, VerdictService } from "../../src/services/verdicts";
import { makeTempDir, removeTempDirs, waitFor } from "../helpers";

let repos: Repositories;
let hub: EventHub;
let inbox: InboxService;
let verdicts: VerdictService;
let events: ServerEvent[];
let clock: number;
let started: StartAgentRun[];
let cancelled: string[];
let gitCalls: { projectId: string; action: ProjectGitAction; message?: string }[];
let gitFails: boolean;
let processes: Map<string, ProcessInfo>;
let builds: Map<string, BuildJob>;

const at = () => new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)).toISOString();

function save(run: AgentRun): AgentRun {
  repos.agentRuns.save(run);
  hub.publish({ type: "agent.updated", run: { ...run } });
  return run;
}

function chatRun(overrides: Partial<AgentRun> = {}): AgentRun {
  return save({
    ...sampleAgentRun,
    id: createId("agentRun"),
    projectId: "app",
    prompt: "Fix the sidebar",
    attachments: [],
    sessionId: `sess-${clock}`,
    resumedSessionId: null,
    state: "running",
    startedAt: at(),
    ...overrides,
  });
}

const end = (run: AgentRun, state: AgentRun["state"], text: string | null = null) =>
  save({ ...run, state, endedAt: at(), result: state === "succeeded" ? text : null, error: state === "failed" ? text : null });

const current = (id: string) => verdicts.get(id);
const verdictItems = () => repos.inbox.where("kind = 'verdict'");

function endProcess(info: ProcessInfo, exitCode: number): void {
  const ended: ProcessInfo = { ...info, state: exitCode === 0 ? "exited" : "failed", exitCode, endedAt: at() };
  processes.set(info.id, ended);
  hub.publish({ type: "process.updated", process: ended });
}

beforeEach(() => {
  clock = 0;
  events = [];
  started = [];
  cancelled = [];
  gitCalls = [];
  gitFails = false;
  processes = new Map();
  builds = new Map();
  repos = new Repositories(openDatabase(join(makeTempDir("verdicts"), "db.sqlite")));
  hub = new EventHub(silentLogger);
  hub.subscribe((event) => events.push(event));
  inbox = new InboxService(repos, hub, silentLogger);
  inbox.follow(hub);
  verdicts = new VerdictService(
    repos,
    hub,
    {
      inbox,
      agentRuns: {
        start: (input) => {
          started.push(input);
          return chatRun({ projectId: input.projectId ?? null, prompt: input.prompt });
        },
        cancel: async (id) => {
          cancelled.push(id);
          return end(repos.agentRuns.get(id)!, "cancelled");
        },
      },
      projects: {
        require: (id) => {
          if (id === "missing") throw notFound(`Project ${id} not found`);
          return { id, path: `/projects/${id}`, exists: true };
        },
        runGit: async (projectId, input) => {
          gitCalls.push({ projectId, ...input });
          if (gitFails) throw conflict("nothing to commit");
          return { action: input.action, output: `${input.action} ok` };
        },
      },
      builds: {
        start: async (input) => {
          const build: BuildJob = { ...sampleBuild, id: createId("build"), projectId: input.projectId, target: input.target, state: "queued", artifacts: [] };
          builds.set(build.id, build);
          setTimeout(() => {
            const done: BuildJob = { ...build, state: "succeeded", artifacts: sampleBuild.artifacts };
            builds.set(build.id, done);
            hub.publish({ type: "build.updated", build: done });
          }, 5);
          return build;
        },
        cancel: async (id) => builds.get(id)!,
        get: (id) => builds.get(id)!,
      },
      processes: {
        start: async (input) => {
          const info: ProcessInfo = { ...sampleProcess, id: createId("process"), projectId: input.projectId, command: input.command, state: "running", exitCode: null };
          processes.set(info.id, info);
          if (input.command !== "hang") setTimeout(() => endProcess(info, input.command === "false" ? 1 : 0), 5);
          return info;
        },
        stop: async (id) => {
          endProcess(processes.get(id)!, 143);
          return processes.get(id)!;
        },
        get: (id) => processes.get(id)!,
        logTail: (id) => [{ seq: 1, ts: at(), stream: "stdout", text: `output of ${String(processes.get(id)?.command)}` }],
      },
    },
    silentLogger,
  );
  verdicts.follow();
});

afterEach(removeTempDirs);

describe("several verdicts at once", () => {
  test("a new verdict starts while others watch, even over the same chat", () => {
    const [a, b] = [chatRun(), chatRun()];
    const first = verdicts.create({ agentRunIds: [a.id] });
    const second = verdicts.create({ agentRunIds: [b.id] });
    const third = verdicts.create({ agentRunIds: [a.id, b.id] });
    expect(verdicts.list({ active: "1" })).toHaveLength(3);
    end(a, "succeeded");
    expect([first, second, third].map((verdict) => current(verdict.id).state)).toEqual(["done", "watching", "watching"]);
    end(b, "succeeded");
    expect([second, third].map((verdict) => current(verdict.id).state)).toEqual(["done", "done"]);
  });
});

describe("verdicts", () => {
  test("one chat per session, following its latest run, named after the shared project", () => {
    const first = chatRun({ prompt: "Fix   the\nsidebar", sessionId: "s1" });
    end(first, "succeeded", "Fixed");
    const followUp = chatRun({ prompt: "Also the header", sessionId: "s1", resumedSessionId: "s1" });
    const other = chatRun({ sessionId: null });
    const verdict = verdicts.create({ agentRunIds: [first.id, followUp.id, other.id] });
    expect(verdict.name).toBe("app");
    expect(verdict.state).toBe("watching");
    expect(verdict.notify).toEqual({ attention: true, failure: true, eachFinished: false, allFinished: true });
    expect(verdict.chats.map((chat) => [chat.agentRunId, chat.sessionId, chat.title, chat.status])).toEqual([
      [followUp.id, "s1", "Fix the sidebar", "running"],
      [other.id, null, "Fix the sidebar", "running"],
    ]);
    expect(() => verdicts.create({ agentRunIds: ["run_0123456789ab"] })).toThrow("not found");
  });

  test("tracks attention, follow-ups and outcomes, notifying once per transition", async () => {
    const a = chatRun({ sessionId: "sa", prompt: "Fix A" });
    const b = chatRun({ sessionId: "sb", projectId: "web", prompt: "Fix B" });
    const verdict = verdicts.create({ agentRunIds: [a.id, b.id], name: "Bugs", notify: { eachFinished: true }, requireSuccess: false });
    expect(verdict.name).toBe("Bugs");

    inbox.add({ kind: "permission", title: "Permission", body: "Claude needs your permission to use Bash", sessionId: "sa" });
    expect(current(verdict.id).chats[0]).toMatchObject({ status: "attention", detail: "Claude needs your permission to use Bash" });
    const [item] = verdictItems();
    expect(item).toMatchObject({ verdictId: verdict.id, title: "Bugs: needs attention", body: "Fix A: Claude needs your permission to use Bash", readAt: null });

    end(a, "succeeded", "Done with A");
    expect(current(verdict.id).chats[0]).toMatchObject({ status: "succeeded", detail: "Done with A" });
    const followUp = chatRun({ sessionId: "sa", resumedSessionId: "sa", prompt: "One more thing" });
    expect(current(verdict.id).chats[0]).toMatchObject({ agentRunId: followUp.id, status: "running", detail: null, title: "Fix A" });

    end(followUp, "succeeded", "Done again");
    end(b, "failed", "boom");
    const done = current(verdict.id);
    expect(done.state).toBe("done");
    expect(done.chats.map((chat) => chat.status)).toEqual(["succeeded", "failed"]);
    expect(verdictItems()).toHaveLength(1);
    expect(verdictItems()[0]).toMatchObject({ title: "Bugs: all chats finished", body: "2 chats finished, 1 without success", readAt: null });
    expect(events.filter((event) => event.type === "inbox.updated" && event.item?.kind === "verdict").map((event) => event.type === "inbox.updated" && event.item?.title)).toEqual([
      "Bugs: needs attention",
      "Bugs: a chat succeeded",
      "Bugs: a chat succeeded",
      "Bugs: a chat failed",
      "Bugs: all chats finished",
    ]);
  });

  test("requireSuccess fails the verdict and skips the actions when a chat did not succeed", () => {
    const a = chatRun();
    const verdict = verdicts.create({ agentRunIds: [a.id], actions: [{ kind: "git", action: "push" }] });
    end(a, "cancelled");
    const failed = current(verdict.id);
    expect(failed).toMatchObject({ state: "failed", actionResults: [{ state: "skipped" }] });
    expect(failed.completedAt).not.toBeNull();
    expect(gitCalls).toEqual([]);
    expect(verdictItems()[0]).toMatchObject({ title: "app: failed", body: "1 chat finished, 1 without success; the actions were skipped" });
  });

  test("runs the actions in order once every chat finished", async () => {
    const a = chatRun({ prompt: "Fix A" });
    const b = chatRun({ prompt: "Fix B" });
    const actions: VerdictAction[] = [
      { kind: "git", action: "commit" },
      { kind: "command", command: "bun run electron:dist" },
      { kind: "build", target: "web" },
      { kind: "prompt", prompt: "Push it", mode: "acceptEdits", agent: "opencode", providerId: "opencode", model: "openai/gpt-5" },
    ];
    const verdict = verdicts.create({ agentRunIds: [a.id, b.id], name: "Sidebar", actions, requireSuccess: false });
    end(a, "succeeded");
    expect(current(verdict.id).state).toBe("watching");
    expect(verdicts.update(verdict.id, { notify: { allFinished: true } }).notify.eachFinished).toBe(false);
    end(b, "failed", "nope");
    expect(current(verdict.id).state).toBe("acting");
    expect(() => verdicts.update(verdict.id, { name: "x" })).toThrow("only a watching verdict");

    await waitFor(() => started.length === 1);
    expect(started[0]).toMatchObject({ projectId: "app", prompt: "Push it", mode: "acceptEdits", agent: "opencode", providerId: "opencode", model: "openai/gpt-5" });
    const prompt = current(verdict.id).actionResults[3]!;
    expect(prompt.state).toBe("running");
    end(repos.agentRuns.get(prompt.refId!)!, "succeeded", "Pushed");

    const done = await waitFor(() => (current(verdict.id).state === "done" ? current(verdict.id) : null));
    expect(gitCalls).toEqual([{ projectId: "app", action: "commit", message: "Sidebar\n\n- Fix A\n- Fix B" }]);
    expect(done.actionResults.map((result) => [result.state, result.detail])).toEqual([
      ["succeeded", "commit ok"],
      ["succeeded", "output of bun run electron:dist"],
      ["succeeded", `Built ${sampleBuild.artifacts.map((artifact) => artifact.fileName).join(", ")}`],
      ["succeeded", "Pushed"],
    ]);
    expect(done.actionResults.map((result) => result.refId !== null)).toEqual([false, true, true, true]);
    expect(verdictItems()[0]).toMatchObject({ title: "Sidebar: done", body: "4 actions succeeded" });
  });

  test("a failed action fails the verdict and skips the rest", async () => {
    const a = chatRun();
    end(a, "succeeded");
    const verdict = verdicts.create({ agentRunIds: [a.id], actions: [{ kind: "command", command: "false" }, { kind: "git", action: "push" }] });
    expect(verdict.state).toBe("acting");
    const failed = await waitFor(() => (current(verdict.id).state === "failed" ? current(verdict.id) : null));
    expect(failed.actionResults.map((result) => result.state)).toEqual(["failed", "skipped"]);
    expect(failed.actionResults[0]?.detail).toBe("output of false");
    expect(gitCalls).toEqual([]);
    expect(verdictItems()[0]).toMatchObject({ title: "app: failed", body: "Action 1 (command) failed: output of false" });

    gitFails = true;
    const second = verdicts.create({ agentRunIds: [a.id], actions: [{ kind: "git", action: "commit", message: "msg" }] });
    const gitFailed = await waitFor(() => (current(second.id).state === "failed" ? current(second.id) : null));
    expect(gitFailed.actionResults[0]).toMatchObject({ state: "failed", detail: "nothing to commit" });
  });

  test("cancel stops the running action; run starts the actions at once", async () => {
    const a = chatRun();
    const verdict = verdicts.create({ agentRunIds: [a.id], actions: [{ kind: "prompt", prompt: "Ship it" }, { kind: "command", command: "echo" }] });
    expect(verdicts.run(verdict.id).state).toBe("acting");
    expect(() => verdicts.run(verdict.id)).toThrow("only a watching verdict");
    await waitFor(() => current(verdict.id).actionResults[0]?.refId);
    const cancelledVerdict = verdicts.cancel(verdict.id);
    expect(cancelledVerdict.state).toBe("cancelled");
    expect(cancelledVerdict.actionResults.map((result) => [result.state, result.detail])).toEqual([
      ["failed", "Cancelled"],
      ["skipped", null],
    ]);
    await waitFor(() => cancelled.length === 1);
    await Bun.sleep(20);
    expect(current(verdict.id).state).toBe("cancelled");
    expect(() => verdicts.cancel(verdict.id)).toThrow("already cancelled");
  });

  test("actions need a project when the chats span several", () => {
    const a = chatRun({ projectId: "app" });
    const b = chatRun({ projectId: "web" });
    expect(() => verdicts.create({ agentRunIds: [a.id, b.id], actions: [{ kind: "git", action: "push" }] })).toThrow("span several projects");
    expect(verdicts.create({ agentRunIds: [a.id, b.id], actions: [{ kind: "git", action: "push", projectId: "web" }] }).name).toBe("2 chats");
    expect(() => verdicts.create({ agentRunIds: [a.id], actions: [{ kind: "git", action: "push", projectId: "missing" }] })).toThrow("not found");
    const loose = chatRun({ projectId: null });
    expect(verdicts.create({ agentRunIds: [loose.id], actions: [{ kind: "prompt", prompt: "hi" }] }).name).toBe("1 chat");
    expect(() => verdicts.create({ agentRunIds: [loose.id], actions: [{ kind: "command", command: "ls" }] })).toThrow("have no project");
  });

  test("list, active filter and delete", () => {
    const a = chatRun();
    const watching = verdicts.create({ agentRunIds: [a.id] });
    end(a, "succeeded");
    const done = verdicts.create({ agentRunIds: [a.id] });
    expect(done.state).toBe("done");
    expect(verdicts.list().map((verdict) => verdict.id)).toEqual([done.id, watching.id]);
    expect(verdicts.list({ active: "1" }).map((verdict) => verdict.id)).toEqual([]);
    inbox.add({ kind: "verdict", title: "t", body: "b", verdictId: done.id });
    expect(verdicts.delete(done.id).id).toBe(done.id);
    expect(events.at(-1)).toEqual({ type: "verdict.deleted", id: done.id });
    expect(() => verdicts.get(done.id)).toThrow("not found");
    expect(verdictItems().every((item) => item.verdictId !== done.id)).toBe(true);
  });

  test("after a restart, acting verdicts fail and watching ones catch up", () => {
    const a = chatRun();
    const watching = verdicts.create({ agentRunIds: [a.id] });
    const acting: Verdict = {
      ...watching,
      id: createId("verdict"),
      actions: [{ kind: "command", command: "make" }, { kind: "git", action: "push" }],
      actionResults: [
        { state: "running", detail: null, refId: null, startedAt: at(), endedAt: null },
        { state: "pending", detail: null, refId: null, startedAt: null, endedAt: null },
      ],
      state: "acting",
    };
    repos.verdicts.save(acting);
    repos.agentRuns.save({ ...a, state: "failed", error: "The controller restarted before this finished", endedAt: at() });
    verdicts.reconcile();
    expect(current(acting.id)).toMatchObject({ state: "failed", actionResults: [{ state: "failed", detail: VERDICT_RESTART_DETAIL }, { state: "skipped" }] });
    expect(current(watching.id)).toMatchObject({ state: "failed", chats: [{ status: "failed" }] });
  });

  test("commit message from the chats' titles", () => {
    expect(commitMessage({ name: "n", chats: [{ ...sampleVerdictChat, title: "Only one" }] })).toBe("Only one");
  });
});

const sampleVerdictChat = {
  agentRunId: "run_0123456789",
  sessionId: null,
  projectId: null,
  title: "",
  status: "running" as const,
  detail: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
};
