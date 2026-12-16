import { describe, expect, it } from "vitest";
import { claudeRows, controllerRows, deviceRows, frameworkLabel, recentItems } from "./host-model";

const NOW = Date.parse("2026-12-15T12:00:00Z") / 1000;

describe("host overview model", () => {
  it("describes the controller with its Tailscale address and sign-in", () => {
    const direct = { active: true, pairing: { kind: "ready" as const, link: "tesseract://pair", url: "http://100.64.0.2:7702", name: "arch", local: false } };
    const rows = controllerRows("Online", direct, null);
    expect(rows).toEqual([
      ["Status", "Online"],
      ["Address", "http://100.64.0.2:7702"],
      ["Tailscale", "—", true],
    ]);
    expect(controllerRows("Online", { ...direct, pairing: { ...direct.pairing, local: true } }, null)[1]?.[1]).toBe("Only this computer (127.0.0.1)");
  });

  it("lists phones by last use and Claude accounts by login", () => {
    const rows = deviceRows(
      [
        { id: "a", name: "Old", accountId: "x", service: "host-workspace", createdAt: "2026-12-01T00:00:00Z", lastUsedAt: null },
        { id: "b", name: "Pixel", accountId: "x", service: "host-workspace", createdAt: "2026-12-01T00:00:00Z", lastUsedAt: "2026-12-15T11:00:00Z" },
      ],
      NOW,
    );
    expect(rows.map(([name]) => name)).toEqual(["Pixel", "Old"]);
    expect(rows[0]?.[1]).toBe("last used 1h ago");
    expect(claudeRows([{ id: "1", configDir: "/h/.claude", primary: true, login: "signed-in", email: "me@x", displayName: null, organization: null, subscriptionType: "max", expiresAt: null, settings: { settingsJson: true, claudeMd: false, skills: 0, agents: 0, commands: 0, outputStyles: 0 } }])).toEqual([
      ["me@x", "Signed in · max"],
    ]);
  });

  it("shows the framework only when the controller reports a known one", () => {
    expect(frameworkLabel({ id: "a", framework: "expo" })).toBe("Expo");
    expect(frameworkLabel({ id: "a", framework: "unknown" })).toBeNull();
    expect(frameworkLabel({ id: "a" })).toBeNull();
    const items = recentItems(
      [{ id: "app", name: "app", logo: null, running: 2, runs: [] }, { id: null, name: "No project", logo: null, running: 0, runs: [{ id: "r", title: "t", tone: "neutral", running: false, time: "1h ago" }] }],
      [{ id: "app", framework: "next" } as never],
    );
    expect(items.map((item) => [item.label, item.value])).toEqual([
      ["app · Next.js", "2 running"],
      ["No project", "1h ago"],
    ]);
    expect(items[0]?.target).toEqual({ page: "projects", params: { projectId: "app" } });
  });
});
