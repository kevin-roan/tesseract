import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GitService } from "../../src/services/git";

const sh = (cwd: string, cmd: string) => Bun.spawnSync(["sh", "-c", cmd], { cwd });

test("diffSince shows only what changed after the snapshot", async () => {
  const dir = mkdtempSync(join(tmpdir(), "snap-"));
  try {
    sh(dir, "git init -q && git config user.email a@b.c && git config user.name t");
    writeFileSync(join(dir, "old.txt"), "one\n");
    sh(dir, "git add . && git commit -qm init");
    writeFileSync(join(dir, "before.txt"), "already dirty\n");
    const git = new GitService(null);
    expect(await git.snapshot(dir, "refs/tesseract/runs/x")).toBe(true);
    writeFileSync(join(dir, "new.txt"), "fresh\n");
    writeFileSync(join(dir, "old.txt"), "two\n");
    const diff = await git.diffSince(dir, "refs/tesseract/runs/x");
    expect(diff?.patch).toContain("new.txt");
    expect(diff?.patch).toContain("old.txt");
    expect(diff?.patch).not.toContain("before.txt");
    expect(await git.diffSince(dir, "refs/tesseract/runs/none")).toBeNull();
    expect(sh(dir, "git status --porcelain").stdout.toString()).not.toContain("A ");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
