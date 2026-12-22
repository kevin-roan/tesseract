import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listReceivedFiles } from "./received";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tesseract-test-received-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function write(name: string, seconds: number) {
  writeFileSync(join(dir, name), "data");
  utimesSync(join(dir, name), seconds, seconds);
}

describe("listReceivedFiles", () => {
  it("lists files newest first and skips folders, hidden files and unfinished transfers", async () => {
    write("old.png", 1_000);
    write("new file.zip", 2_000);
    write(".DS_Store", 3_000);
    write("video.mp4.partial", 3_000);
    write("gone.txt.deleted", 3_000);
    mkdirSync(join(dir, "extracted"));
    expect(await listReceivedFiles(dir)).toEqual([
      { name: "new file.zip", path: join(dir, "new file.zip"), sizeBytes: 4, receivedAt: new Date(2_000_000).toISOString() },
      { name: "old.png", path: join(dir, "old.png"), sizeBytes: 4, receivedAt: new Date(1_000_000).toISOString() },
    ]);
  });

  it("is empty before the first file arrives", async () => {
    expect(await listReceivedFiles(join(dir, "missing"))).toEqual([]);
  });
});
