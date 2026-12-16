import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claudeProjectDirName, locateSession, resumeCwd, resumeLocation } from "../src/services/claude-sessions";

const root = mkdtempSync(join(tmpdir(), "claude-sessions-"));
const work = join(root, "work");
const personal = join(root, "personal");
const elsewhere = join(root, "repos", "shop");
mkdirSync(elsewhere, { recursive: true });

function transcript(configDir: string, cwd: string, sessionId: string, lines: unknown[]): void {
  const dir = join(configDir, "projects", claudeProjectDirName(cwd));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${sessionId}.jsonl`), lines.map((line) => JSON.stringify(line)).join("\n"));
}

transcript(personal, elsewhere, "s-1", [{ type: "summary" }, { type: "user", cwd: elsewhere }]);

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("resuming a Claude session", () => {
  test("finds the session in any account with the directory it ran in", () => {
    expect(locateSession([work, personal], "s-1")).toEqual({ dirName: claudeProjectDirName(elsewhere), cwd: elsewhere });
    expect(locateSession([work, personal], "missing")).toBeNull();
  });

  test("moves the run to the chat's directory only when Claude would not find it from the planned one", () => {
    const location = locateSession([personal], "s-1")!;
    expect(resumeCwd(location, elsewhere)).toBeNull();
    expect(resumeCwd(location, join(root, "workspace"))).toBe(elsewhere);
  });

  test("resolves where a resumed chat or Claude terminal has to start", () => {
    const config = { claudeAccounts: [{ configDir: work }, { configDir: personal }], projectsDir: join(root, "projects"), runtime: "sandbox" };
    const planned = join(root, "projects", "app");
    expect(resumeLocation(config, "s-1", elsewhere, null)).toEqual({ cwd: elsewhere, projectId: null });
    expect(resumeLocation(config, "s-1", planned, "app")).toEqual({ cwd: elsewhere, projectId: null });
    expect(resumeLocation(config, "missing", planned, "app")).toEqual({ cwd: planned, projectId: "app" });
  });
});
