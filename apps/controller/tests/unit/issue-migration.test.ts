import { afterEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { openDatabase } from "../../src/db/database";
import { Repositories } from "../../src/db/repositories";
import { makeTempDir, removeTempDirs } from "../helpers";

const TS = "2026-01-01T00:00:00.000Z";

afterEach(() => removeTempDirs());

describe("issues migration", () => {
  test("keeps existing issues, allows no project and adds assignee names", () => {
    const path = join(makeTempDir("issues-db"), "state.db");
    const old = openDatabase(path);
    old.run("DROP TABLE issues");
    old.run(`CREATE TABLE issues (
      id TEXT PRIMARY KEY, project_id TEXT NOT NULL, number INTEGER NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL, priority TEXT NOT NULL, assignee TEXT, labels TEXT NOT NULL DEFAULT '[]', sort_order REAL NOT NULL,
      agent_run_id TEXT, agent_state TEXT, session_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT)`);
    old.query("INSERT INTO issues (id, project_id, number, title, status, priority, assignee, sort_order, created_at, updated_at) VALUES ('iss_old0000000', 'app', 4, 'Old', 'todo', 'none', 'me', 0, ?, ?)").run(TS, TS);
    // Back to the schema just before the issues_next migration (22): undo 23 (title), 24 (verdicts) and 25 (agent).
    old.run("ALTER TABLE agent_runs DROP COLUMN title");
    old.run("ALTER TABLE agent_runs DROP COLUMN agent");
    old.run("ALTER TABLE agent_runs DROP COLUMN effort");
    old.run("ALTER TABLE agent_runs DROP COLUMN provider_id");
    old.run("ALTER TABLE agent_runs DROP COLUMN forked_from_session_id");
    old.run("ALTER TABLE agent_runs DROP COLUMN forked_from_run_id");
    old.run("ALTER TABLE agent_runs DROP COLUMN brain_contexts");
    old.run("ALTER TABLE agent_runs DROP COLUMN needs_me");
    old.run("ALTER TABLE agent_runs DROP COLUMN limit_resets_at");
    old.run("ALTER TABLE agent_runs DROP COLUMN auto_resume_at");
    old.run("DROP INDEX inbox_by_verdict");
    old.run("ALTER TABLE inbox DROP COLUMN verdict_id");
    old.run("DROP TABLE verdicts");
    old.run("ALTER TABLE live_activity_tokens DROP COLUMN pinned");
    old.run("ALTER TABLE live_activity_tokens DROP COLUMN auth_device_id");
    old.run("ALTER TABLE push_devices DROP COLUMN auth_device_id");
    old.run("PRAGMA user_version = 22");
    old.close();

    const repos = new Repositories(openDatabase(path));
    expect(repos.issues.get("iss_old0000000")).toMatchObject({ projectId: "app", number: 4, assignee: "me", assigneeName: null });
    const loose = { ...repos.issues.get("iss_old0000000")!, id: "iss_new0000000", projectId: null, number: repos.nextIssueNumber(null), assignee: "person" as const, assigneeName: "Ada" };
    repos.issues.save(loose);
    expect(repos.issues.get(loose.id)).toMatchObject({ projectId: null, number: 1, assigneeName: "Ada" });
    expect(repos.nextIssueNumber(null)).toBe(2);
    expect(repos.nextIssueNumber("app")).toBe(1);
    expect(repos.issueList({ projectId: "none" }, 10).map((issue) => issue.id)).toEqual([loose.id]);
    expect(repos.minIssueSortOrder(null, "todo")).toBe(0);
    expect(() => repos.issues.save({ ...loose, id: "iss_dup0000000" })).toThrow();
  });
});
