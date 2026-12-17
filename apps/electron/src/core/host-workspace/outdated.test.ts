import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { controllerBuiltAt, workspaceOutdated } from "./runner";

const URL = "http://127.0.0.1:7702";

function serve(routes: Record<string, () => Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => routes[url.slice(URL.length)]?.() ?? new Response("", { status: 404 })),
  );
}

const status = (startedAt: string) => () => Response.json({ startedAt });
const folders = () => Response.json([]);

describe("workspaceOutdated", () => {
  let dir: string;
  beforeEach(() => (dir = mkdtempSync(join(tmpdir(), "outdated-"))));
  afterEach(() => {
    vi.unstubAllGlobals();
    rmSync(dir, { recursive: true, force: true });
  });

  it("a controller without the folder browser is outdated", async () => {
    serve({ "/v1/status": status("2026-12-17T10:00:00.000Z") });
    expect(await workspaceOutdated(URL, "t")).toBe(true);
  });

  it("a controller that started before the app's controller was replaced is outdated", async () => {
    const built = Date.parse("2026-12-17T10:00:00.000Z");
    serve({ "/v1/host/folders": folders, "/v1/status": status("2026-12-16T15:00:00.000Z") });
    expect(await workspaceOutdated(URL, "t", built)).toBe(true);
    serve({ "/v1/host/folders": folders, "/v1/status": status("2026-12-17T11:00:00.000Z") });
    expect(await workspaceOutdated(URL, "t", built)).toBe(false);
    expect(await workspaceOutdated(URL, "t", null)).toBe(false);
  });

  it("reads when the controller executable was replaced; commands that are not files have no date", () => {
    const bin = join(dir, "tesseract-controller");
    writeFileSync(bin, "");
    const when = new Date("2026-12-17T10:00:00.000Z");
    utimesSync(bin, when, when);
    expect(controllerBuiltAt([bin, "host", "workspace", "serve"])).toBe(when.getTime());
    expect(controllerBuiltAt(["bun", "apps/controller/src/index.ts"])).toBeNull();
    expect(controllerBuiltAt([join(dir, "missing")])).toBeNull();
  });
});
