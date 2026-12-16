import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { ServerEventSchema } from "@tesseract/protocol";
import { makeTempDir, removeTempDirs, startTestController, writeFiles, type TestController, type WsClient } from "./helpers";

let t: TestController;
let events: WsClient;
let projects: string;

const changedEvents = (id: string) =>
  events.messages.filter((message) => {
    const event = ServerEventSchema.safeParse(message);
    return event.success && event.data.type === "sync.changed" && event.data.projectId === id;
  }).length;

const settle = () => Bun.sleep(300);

beforeAll(async () => {
  const workspace = makeTempDir("sync-watch");
  projects = join(workspace, "projects");
  t = await startTestController({ workspace, controller: { syncWatch: { debounceMs: 50, enabled: true } } });
  events = await t.socket("/v1/events");

  const source = makeTempDir("sync-watch-source");
  writeFiles(source, { "index.js": "1\n", "lib/util.js": "util\n" });
  const archive = Bun.spawnSync(["tar", "-c", "-z", "-f", "-", "-C", source, "."], { stdout: "pipe" }).stdout;
  const response = await fetch(`${t.baseUrl}/v1/projects/app/sync`, {
    method: "POST",
    headers: { Authorization: `Bearer ${t.controller.services.token}`, "Content-Type": "application/gzip" },
    body: archive,
  });
  expect(response.status).toBeLessThan(300);
  await settle();
});

afterAll(async () => {
  events.close();
  await t.stop();
  removeTempDirs();
});

describe("project watch", () => {
  test("an edit after the push publishes sync.changed", async () => {
    const before = changedEvents("app");
    writeFiles(join(projects, "app"), { "lib/util.js": "edited\n" });
    await events.waitFor((message) => {
      const event = ServerEventSchema.safeParse(message);
      return event.success && event.data.type === "sync.changed" && changedEvents("app") > before;
    });
    expect(changedEvents("app")).toBeGreaterThan(before);
  });

  test("rewriting the same content publishes nothing more", async () => {
    await settle();
    const before = changedEvents("app");
    writeFiles(join(projects, "app"), { "lib/util.js": "edited\n" });
    await settle();
    expect(changedEvents("app")).toBe(before);
  });

  test("edits under node_modules are ignored", async () => {
    const before = changedEvents("app");
    writeFiles(join(projects, "app"), { "node_modules/dep/index.js": "dep\n" });
    await settle();
    expect(changedEvents("app")).toBe(before);
  });
});
