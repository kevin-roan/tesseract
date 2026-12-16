import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../src/config";
import { HostFolderService, withFolderTimeout } from "../src/services/host-folders";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("folders that wait for a macOS consent prompt", () => {
  test("a blocked folder fails in time, is bounded, and recovers once answered", async () => {
    const release: (() => void)[] = [];
    const stuck = () => new Promise<void>((resolve) => release.push(resolve));
    const calls = await Promise.allSettled([1, 2, 3].map(() => withFolderTimeout(stuck, 20)));
    for (const call of calls) expect(call).toMatchObject({ status: "rejected", reason: { code: "unavailable" } });
    await expect(withFolderTimeout(async () => "never runs", 20)).rejects.toMatchObject({ code: "unavailable" });
    for (const done of release) done();
    await Bun.sleep(0);
    expect(await withFolderTimeout(async () => "ok", 20)).toBe("ok");
  });

  test("listing the home never looks inside a guarded folder on macOS", async () => {
    const home = mkdtempSync(join(tmpdir(), "tess-folders-"));
    dirs.push(home);
    mkdirSync(join(home, "Documents", ".git"), { recursive: true });
    mkdirSync(join(home, "Dev", ".git"), { recursive: true });
    const config = loadConfig({ HOME: home, TESSERACT_RUNTIME: "host", TESSERACT_WORKSPACE: join(home, ".ws") });
    const git = async (platform: NodeJS.Platform) =>
      Object.fromEntries((await new HostFolderService(config, platform).list()).entries.map((entry) => [entry.name, entry.git]));
    expect(await git("darwin")).toEqual({ Dev: true, Documents: false });
    expect(await git("linux")).toEqual({ Dev: true, Documents: true });
  });
});
