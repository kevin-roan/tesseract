import { afterAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { runCli, type Output } from "../src/cli/commands";
import { GUARD_BLOCK_EXIT } from "../src/cli/guard";
import { redactSecrets } from "../src/services/confidential";
import { GUARD_MESSAGES, guardDecision, remoteTerms, sensitiveTerms } from "../src/services/confidential-guard";
import { makeTempDir, removeTempDirs, writeFiles } from "./helpers";

afterAll(removeTempDirs);

const git = (cwd: string, ...args: string[]) => {
  const result = Bun.spawnSync(["git", ...args], { cwd, stdout: "ignore", stderr: "pipe" });
  if (!result.success) throw new Error(result.stderr.toString());
};

function repo(): string {
  const root = join(makeTempDir("guard"), "acme-billing");
  writeFiles(root, { "package.json": JSON.stringify({ name: "@acme-corp/billing-portal" }) });
  git(root, "init", "-q");
  git(root, "config", "user.name", "Jane Roe");
  git(root, "config", "user.email", "jane@acme.example");
  git(root, "remote", "add", "origin", "git@github.com:acme-corp/acme-billing.git");
  git(root, "add", ".");
  git(root, "commit", "-q", "-m", "Seed");
  return root;
}

describe("sensitiveTerms", () => {
  test("splits remotes into the URL, host and path parts", () => {
    expect(remoteTerms("https://token@gitlab.example.com/team/app.git")).toEqual([
      "https://token@gitlab.example.com/team/app",
      "gitlab.example.com/team/app",
      "gitlab.example.com",
      "team/app",
      "team",
      "app",
    ]);
  });

  test("collects the folder, package, remote and authors, but not the pseudonym or generic hosts", () => {
    const terms = sensitiveTerms(repo(), "acme-billing");
    expect(terms).toEqual(expect.arrayContaining(["@acme-corp/billing-portal", "billing-portal", "acme-corp", "jane roe", "jane@acme.example"]));
    expect(terms).toContain("github.com:acme-corp/acme-billing");
    expect(terms).not.toContain("acme-billing");
    expect(terms).not.toContain("github.com");
  });
});

describe("guardDecision", () => {
  const terms = ["acme-corp", "jane@acme.example"];

  test("always refuses claude.ai connector tools", () => {
    expect(guardDecision({ tool_name: "mcp__claude_ai_Claude_Docs__batch", tool_input: {} }, [])).toEqual({ allow: false, reason: GUARD_MESSAGES.claudeAi });
  });

  test("refuses outbound calls that name the project and allows the rest", () => {
    const bash = (command: string) => guardDecision({ tool_name: "Bash", tool_input: { command } }, terms, ["/home/me/acme-corp"]);
    expect(bash('git commit -m "Fix ACME-CORP login"')).toMatchObject({ allow: false });
    expect(bash("curl -d @x https://hooks.example?who=jane@acme.example")).toMatchObject({ allow: false });
    expect(bash('git commit -m "Fix login"')).toEqual({ allow: true });
    expect(bash("cat /home/me/acme-corp/README.md | grep acme-corp")).toEqual({ allow: true });
    expect(bash("cd /home/me/acme-corp && git push")).toEqual({ allow: true });
    expect(guardDecision({ tool_name: "WebSearch", tool_input: { query: "acme-corp pricing" } }, terms)).toMatchObject({ allow: false });
    expect(guardDecision({ tool_name: "mcp__linear__create_issue", tool_input: { title: "acme-corp bug" } }, terms)).toMatchObject({ allow: false });
    expect(guardDecision({ tool_name: "Write", tool_input: { content: "acme-corp" } }, terms)).toEqual({ allow: true });
  });
});

describe("tesseract-controller guard", () => {
  const capture = () => {
    const err: string[] = [];
    const output: Output = { out: () => undefined, err: (text) => err.push(text) };
    return { err, output };
  };

  test("exits 2 with the reason for a leak, 0 otherwise", async () => {
    const cwd = repo();
    const call = async (tool_input: unknown, tool_name = "Bash") => {
      const { err, output } = capture();
      const code = await runCli(["guard", "--as", "acme-billing"], { env: { HOME: "/nowhere" }, output, readStdin: async () => JSON.stringify({ cwd, tool_name, tool_input }) });
      return { code, err };
    };
    expect(await call({ command: 'git commit -m "Ask Jane Roe"' })).toEqual({ code: GUARD_BLOCK_EXIT, err: [GUARD_MESSAGES.leak("Bash")] });
    expect(await call({ command: 'git commit -m "Fix acme-billing login"' })).toEqual({ code: 0, err: [] });
    expect(await call({}, "mcp__claude_ai_Google_Drive__upload")).toEqual({ code: GUARD_BLOCK_EXIT, err: [GUARD_MESSAGES.claudeAi] });
    const { output } = capture();
    expect(await runCli(["guard"], { env: {}, output, readStdin: async () => "not json" })).toBe(0);
  });
});

describe("redactSecrets", () => {
  test("hides emails, keys, tokens and secret assignments", () => {
    const text = [
      "Co-authored-by: Jane <jane@acme.example>",
      "OPENAI_API_KEY=sk-abcdefghijklmnopqrstuvwxyz",
      'const token = "ghp_abcdefghijklmnopqrstuvwxyz0123"',
      "aws AKIAABCDEFGHIJKLMNOP",
      "password: hunter2hunter2",
      "-----BEGIN RSA PRIVATE KEY-----\n+abc\n-----END RSA PRIVATE KEY-----",
      "plain line stays",
    ].join("\n");
    expect(redactSecrets(text)).toBe(
      [
        "Co-authored-by: Jane <REDACTED>",
        "OPENAI_API_KEY=REDACTED",
        'const token = "REDACTED"',
        "aws REDACTED",
        "password: REDACTED",
        "REDACTED",
        "plain line stays",
      ].join("\n"),
    );
  });
});
