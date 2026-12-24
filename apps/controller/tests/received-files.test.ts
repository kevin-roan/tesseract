import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, symlinkSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { ReceivedFileListSchema, restPaths } from "@tesseract/protocol";
import { loadConfig } from "../src/config";
import { ReceivedFileService } from "../src/services/received-files";
import { makeTempDir, removeTempDirs, startTestController, writeFiles, type TestController } from "./helpers";

const PHOTO = "Sign-in · splash → login.png";

let t: TestController;

beforeAll(async () => {
  const root = makeTempDir("received");
  const dir = join(root, "Tesseract");
  writeFiles(root, { "secret.txt": "secret" });
  writeFiles(dir, { "old.log": "old", [PHOTO]: "photo", "movie.mp4.partial": "half", ".hidden": "x", "folder/inner.txt": "inner" });
  utimesSync(join(dir, "old.log"), new Date("2026-01-01T00:00:00Z"), new Date("2026-01-01T00:00:00Z"));
  symlinkSync(join(root, "secret.txt"), join(dir, "link.txt"));
  t = await startTestController({ workspace: join(root, "workspace"), env: { TESSERACT_RUNTIME: "host", TESSERACT_TAILDROP_DIR: dir } });
});

afterAll(async () => {
  await t.stop();
  removeTempDirs();
});

describe("GET /v1/received", () => {
  test("lists finished top-level files, newest first", async () => {
    const { status, body } = await t.json("GET", restPaths.receivedFiles());
    expect(status).toBe(200);
    expect(ReceivedFileListSchema.parse(body).map(({ name, sizeBytes }) => ({ name, sizeBytes }))).toEqual([
      { name: PHOTO, sizeBytes: 5 },
      { name: "old.log", sizeBytes: 3 },
    ]);
  });

  test("defaults to Downloads/Tesseract on the host, tolerates a missing folder and is empty in a sandbox", async () => {
    const home = makeTempDir("received-home");
    const env = { HOME: home, TESSERACT_WORKSPACE: join(home, "ws") };
    const host = loadConfig({ ...env, TESSERACT_RUNTIME: "host" });
    expect(host.taildropDir).toBe(join(home, "Downloads", "Tesseract"));
    expect(await new ReceivedFileService(host).list()).toEqual([]);
    mkdirSync(join(home, "Downloads", "Tesseract"), { recursive: true });
    writeFiles(join(home, "Downloads", "Tesseract"), { "a.txt": "a" });
    expect(await new ReceivedFileService(host).list()).toHaveLength(1);
    expect(await new ReceivedFileService(loadConfig(env)).list()).toEqual([]);
  });
});

describe("GET /v1/received/download", () => {
  test("streams a file with a one-time ticket", async () => {
    const response = await fetch(`${t.baseUrl}${restPaths.receivedFileDownload({ name: PHOTO, ticket: await t.ticket() })}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(await response.text()).toBe("photo");
  });

  test("refuses anything the list leaves out", async () => {
    for (const name of ["link.txt", "folder", ".hidden", "movie.mp4.partial", "missing.txt", ".."]) {
      expect((await t.json("GET", restPaths.receivedFileDownload({ name }))).status).toBe(404);
    }
    expect((await t.json("GET", restPaths.receivedFileDownload({ name: "../secret.txt" }))).status).toBe(400);
  });
});
