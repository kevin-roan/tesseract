import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ClaudeLimitsSchema } from "@tesseract/protocol";
import { ClaudeLimitsService } from "../src/services/claude-limits";
import { makeTempDir, removeTempDirs } from "./helpers";

afterAll(removeTempDirs);

const account = (configDir: string, id = "claude") => ({ id, configDir, globalConfig: join(configDir, ".claude.json"), env: {} });

function signedIn(expiresAt = Date.now() + 3_600_000): string {
  const dir = makeTempDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, ".credentials.json"), JSON.stringify({ claudeAiOauth: { accessToken: "tok", expiresAt } }));
  return dir;
}

describe("ClaudeLimitsService", () => {
  test("maps the usage response and caches it", async () => {
    let calls = 0;
    const service = new ClaudeLimitsService(
      { accounts: () => [account(signedIn())] },
      async (_url, init) => {
        calls += 1;
        expect(init.headers.Authorization).toBe("Bearer tok");
        return Response.json({
          five_hour: { utilization: 12.5, resets_at: "2026-12-14T14:00:00Z" },
          seven_day: { utilization: 40, resets_at: null },
          seven_day_opus: null,
        });
      },
    );
    const first = ClaudeLimitsSchema.parse(await service.limits());
    await service.limits();
    expect(calls).toBe(1);
    expect(first.accounts[0]).toMatchObject({
      session: { utilization: 12.5, resetsAt: "2026-12-14T14:00:00.000Z" },
      weekly: { utilization: 40, resetsAt: null },
      weeklyOpus: null,
      error: null,
    });
  });

  test("reports accounts without a login or with a failing lookup", async () => {
    const service = new ClaudeLimitsService(
      { accounts: () => [account(makeTempDir(), "none"), account(signedIn(), "broken")] },
      async () => new Response("no", { status: 401 }),
    );
    const { accounts } = await service.limits();
    expect(accounts[0]!.error).toContain("Not signed in");
    expect(accounts[1]!.error).toContain("401");
  });
});
