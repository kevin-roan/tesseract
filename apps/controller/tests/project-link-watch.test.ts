import { afterAll, beforeAll, expect, test } from "bun:test";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import type { ServerEvent } from "@tesseract/protocol";
import { linkRepository } from "../src/host/workspace";
import { makeTempDir, removeTempDirs, startTestController, waitFor, writeFiles, type TestController } from "./helpers";

let t: TestController;
let home: string;
const events: ServerEvent[] = [];

beforeAll(async () => {
  home = realpathSync(makeTempDir("link-watch-home"));
  writeFiles(home, { "Projects/web/package.json": "{}" });
  t = await startTestController({
    workspace: join(home, ".local", "share", "ws"),
    env: { TESSERACT_RUNTIME: "host", HOME: home, TESSERACT_AUTO_PROJECTS: "0" },
  });
  t.controller.services.hub.subscribe((event) => events.push(event));
});

afterAll(async () => {
  await t.stop();
  removeTempDirs();
});

test("a link made outside the controller is published at once", async () => {
  linkRepository(t.config, join(home, "Projects", "web"));
  const event = await waitFor(() => events.find((candidate) => candidate.type === "project.updated"), 2_000);
  expect(event).toMatchObject({ project: { id: "web" } });
});
