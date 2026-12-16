import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, realpathSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ClaudeSessionListSchema, ProjectSchema, type Project, type ServerEvent } from "@tesseract/protocol";
import { loadConfig } from "../src/config";
import { transcriptCwd } from "../src/services/auto-projects";
import { makeTempDir, removeTempDirs, startTestController, writeFiles, type TestController } from "./helpers";

let t: TestController;
let home: string;
let outside: string;
const events: ServerEvent[] = [];

function chat(cwd: string, sessionId: string, ageDays = 0): void {
  const dir = join(t.config.claudeConfigDir, "projects", cwd.replace(/[^A-Za-z0-9]/g, "-"));
  mkdirSync(dir, { recursive: true });
  const lines = [
    { type: "file-history-snapshot", messageId: "x" },
    { type: "user", sessionId, cwd, timestamp: new Date().toISOString(), message: { role: "user", content: "hello" } },
  ];
  const file = join(dir, `${sessionId}.jsonl`);
  writeFileSync(file, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  if (ageDays > 0) {
    const at = new Date(Date.now() - ageDays * 24 * 60 * 60 * 1000);
    utimesSync(file, at, at);
  }
}

const links = () => t.controller.services.projects.ids();
const project = async (id: string) => ProjectSchema.parse((await t.json<Project>("GET", `/v1/projects/${id}`)).body);
const target = (id: string) => realpathSync(join(t.config.projectsDir, id));

beforeAll(async () => {
  home = realpathSync(makeTempDir("auto-home"));
  outside = realpathSync(makeTempDir("auto-outside"));
  writeFiles(home, {
    "Projects/web/.git/HEAD": "ref: x",
    "Projects/web/package.json": JSON.stringify({ dependencies: { next: "1" } }),
    "Projects/web/src/page.tsx": "",
    "Projects/mono/.git/HEAD": "ref: x",
    "Projects/mono/package.json": JSON.stringify({ workspaces: ["apps/*"] }),
    "Projects/mono/bun.lock": "",
    "Projects/mono/apps/mobile/package.json": JSON.stringify({ dependencies: { expo: "1" } }),
    "Projects/linked/.git/HEAD": "ref: x",
    "Projects/linked/apps/app/package.json": "{}",
    "Projects/old/.git/HEAD": "ref: x",
    "Projects/untouched/.git/HEAD": "ref: x",
    "code/web/.git/HEAD": "ref: x",
    "code/web/Cargo.toml": "",
    "notes/todo.md": "",
  });
  writeFiles(outside, { "secret/.git/HEAD": "ref: x" });
  t = await startTestController({
    workspace: join(home, ".local", "share", "ws"),
    env: { TESSERACT_RUNTIME: "host", HOME: home },
    controller: { autoProjects: { intervalMs: 3_600_000 } },
  });
  t.controller.services.hub.subscribe((event) => events.push(event));
  writeFileSync(join(t.config.dataDir, "removed-projects.json"), JSON.stringify([{ id: "old", path: join(home, "Projects", "old") }]));
  await t.json("POST", "/v1/projects", { name: "app", path: join(home, "Projects", "linked", "apps", "app") });

  chat(join(home, "Projects", "web", "src"), "s-web");
  chat(join(home, "Projects", "mono", "apps", "mobile"), "s-mono");
  chat(join(home, "Projects", "linked"), "s-linked");
  chat(join(home, "Projects", "old"), "s-old");
  chat(join(home, "Projects", "untouched"), "s-untouched", 90);
  chat(join(home, "code", "web"), "s-code-web");
  chat(join(home, "notes"), "s-notes");
  chat(join(home, "gone"), "s-gone");
  chat(home, "s-home");
  chat(join(outside, "secret"), "s-outside");
  chat(t.workspace, "s-workspace");
  await t.controller.services.autoProjects.discover();
  await t.controller.services.autoProjects.discover();
});

afterAll(async () => {
  await t.stop();
  removeTempDirs();
});

describe("projects from Claude chats", () => {
  test("links the git root of each chat folder, else the folder itself, with deterministic ids", () => {
    expect(links()).toEqual(["app", "mono", "notes", "web", "web-2"]);
    expect(target("web")).toBe(join(home, "Projects", "web"));
    expect(target("web-2")).toBe(join(home, "code", "web"));
    expect(target("mono")).toBe(join(home, "Projects", "mono"));
    expect(target("notes")).toBe(join(home, "notes"));
    expect(lstatSync(join(t.config.projectsDir, "web")).isSymbolicLink()).toBe(true);
  });

  test("skips removed projects, missing folders, the home, the workspace and folders outside the roots", () => {
    const paths = links().map(target);
    for (const skipped of [join(home, "Projects", "old"), join(home, "gone"), home, join(outside, "secret")]) expect(paths).not.toContain(skipped);
    expect(paths.some((path) => path.startsWith(t.workspace))).toBe(false);
  });

  test("a chat at the root of a monorepo with one linked package stays with that project", async () => {
    expect(links()).not.toContain("linked");
    const sessions = ClaudeSessionListSchema.parse((await t.json("GET", "/v1/sessions")).body);
    const of = (id: string) => sessions.find((session) => session.sessionId === id)?.projectId;
    expect(of("s-linked")).toBe("app");
    expect(of("s-web")).toBe("web");
    expect(of("s-mono")).toBe("mono");
    expect(of("s-code-web")).toBe("web-2");
    expect(of("s-gone")).toBeNull();
  });

  test("exposes kind and source and publishes the new projects", async () => {
    expect(await project("web")).toMatchObject({ framework: "next", kind: "next", source: "claude", runtime: "host" });
    expect(await project("mono")).toMatchObject({ kind: "bun", source: "claude" });
    expect(await project("web-2")).toMatchObject({ kind: "rust", source: "claude" });
    expect(await project("app")).toMatchObject({ source: "user" });
    const published = events.flatMap((event) => (event.type === "project.updated" ? [event.project.id] : []));
    expect(published).toEqual(expect.arrayContaining(["mono", "notes", "web", "web-2"]));
  });

  test("a second pass links nothing new, and a removed discovered project stays removed", async () => {
    expect(await t.controller.services.autoProjects.discover()).toEqual([]);
    expect((await t.json("DELETE", "/v1/projects/notes")).status).toBe(200);
    expect(await t.controller.services.autoProjects.discover()).toEqual([]);
    expect(links()).not.toContain("notes");
    expect(existsSync(join(home, "notes", "todo.md"))).toBe(true);
  });

  test("leaves out folders whose chats are older than a month until Claude is used there again", async () => {
    expect(links()).not.toContain("untouched");
    expect(await t.controller.services.autoProjects.discover()).toEqual([]);
    const now = new Date();
    const dir = join(t.config.claudeConfigDir, "projects", join(home, "Projects", "untouched").replace(/[^A-Za-z0-9]/g, "-"));
    utimesSync(join(dir, "s-untouched.jsonl"), now, now);
    expect(await t.controller.services.autoProjects.discover()).toEqual(["untouched"]);
  });

  test("picks up new chats on the next pass", async () => {
    writeFiles(home, { "Projects/api/go.mod": "module api", "Projects/api/.git/HEAD": "ref: x" });
    chat(join(home, "Projects", "api"), "s-api");
    expect(await t.controller.services.autoProjects.discover()).toEqual(["api"]);
    expect(await project("api")).toMatchObject({ kind: "go", source: "claude" });
  });
});

describe("configuration", () => {
  test("TESSERACT_AUTO_PROJECTS is on by default on the host runtime only", () => {
    const env = { HOME: home };
    expect(loadConfig({ ...env, TESSERACT_RUNTIME: "host" }).autoProjects).toBe(true);
    expect(loadConfig({ ...env, TESSERACT_RUNTIME: "host", TESSERACT_AUTO_PROJECTS: "0" }).autoProjects).toBe(false);
    expect(loadConfig({ ...env, TESSERACT_AUTO_PROJECTS: "1" }).autoProjects).toBe(false);
  });

  test("the cwd comes from the head of a transcript", async () => {
    const dir = makeTempDir("auto-head");
    const short = join(dir, "short.jsonl");
    writeFileSync(short, `${JSON.stringify({ type: "summary" })}\n${JSON.stringify({ cwd: "/srv/app" })}\n`);
    expect(await transcriptCwd(short)).toBe("/srv/app");
    const long = join(dir, "long.jsonl");
    writeFileSync(long, `${JSON.stringify({ cwd: "/srv/long", message: "x".repeat(200_000) })}\n`);
    expect(await transcriptCwd(long)).toBe("/srv/long");
    const none = join(dir, "none.jsonl");
    writeFileSync(none, `${JSON.stringify({ message: "x".repeat(200_000), cwd: "/srv/late" })}\n`);
    expect(await transcriptCwd(none)).toBeNull();
  });
});
