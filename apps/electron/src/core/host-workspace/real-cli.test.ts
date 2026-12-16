import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { linkRepo, pairingToken, readPairing, workspaceCommand, type WorkspaceRunner } from "./runner";

const ENTRY = resolve(import.meta.dirname, "../../../../controller/src/index.ts");
const BUN = (process.env.PATH ?? "").split(delimiter).map((dir) => join(dir, "bun")).find((file) => existsSync(file));

describe.skipIf(!BUN)("the real controller CLI", { timeout: 60_000 }, () => {
  let home = "";
  let runner: WorkspaceRunner;

  beforeAll(() => {
    home = mkdtempSync(join(tmpdir(), "tesseract-test-real-cli-"));
    runner = {
      command: [BUN as string, ENTRY],
      env: {
        HOME: home,
        PATH: process.env.PATH,
        XDG_DATA_HOME: join(home, "data"),
        XDG_CONFIG_HOME: join(home, "config"),
        TESSERACT_HOST_WORKSPACE_BIND: "127.0.0.1",
        TESSERACT_HOST_WORKSPACE_PUBLIC_URL: "http://pc.tesseract.internal:7702",
      },
      logFile: join(home, "x.log"),
    };
  });
  afterAll(() => rmSync(home, { recursive: true, force: true }));

  it("adds folders under the wanted id or a free one", async () => {
    const [first, second] = ["a", "b"].map((name) => join(home, name, "app")) as [string, string];
    for (const dir of [first, second]) mkdirSync(dir, { recursive: true });
    expect(await linkRepo(runner, first, { id: "app" })).toMatchObject({ id: "app", created: true });
    expect(await linkRepo(runner, first, { id: "app", restore: true })).toMatchObject({ id: "app", created: false });
    const other = await linkRepo(runner, second, { id: "app" });
    expect(other).toMatchObject({ id: "app-2", created: true });
    expect(other.skipped).toBeUndefined();
  });

  it("prints a pairing with no running controller, and stops nothing", async () => {
    const pairing = await readPairing(runner);
    expect(pairing).toMatchObject({ url: "http://pc.tesseract.internal:7702", localUrl: "http://127.0.0.1:7702", running: null });
    expect(pairingToken(pairing)).toMatch(/\S+/);
    expect(await workspaceCommand(runner, ["stop"])).toEqual({ stopped: false });
  });
});
