import { renderHook } from "@testing-library/react-native";

import { useTabItems } from "@/features/shell/hooks/use-tab-items";
import { APP_TABS } from "@/features/shell/utils/tabs";
import { machineItems, switcherBadge } from "@/features/machines/utils/machines";
import { filterProjects, projectFilters, withActivity } from "@/features/sandbox/utils/projects-tab";
import type { ProjectCardModel } from "@/features/sandbox/types";
import { assignProjectTints, hashedTint, tintWash } from "@/theme";

const mockInbox = { unreadCount: 2 };

jest.mock("@/features/inbox/hooks/use-inbox", () => ({ useInbox: () => ({ data: mockInbox }) }));

const routes = APP_TABS.map(({ name }) => ({ key: `${name}-key`, name }));

describe("useTabItems", () => {
  it("lists the four tabs, badges Chats and navigates to unfocused ones", async () => {
    const navigation = { emit: jest.fn(() => ({ defaultPrevented: false })), navigate: jest.fn() };
    const { result } = await renderHook(() => useTabItems({ state: { index: 0, routes }, navigation }));
    expect(result.current.map(({ label }) => label)).toEqual(["Chats", "Projects", "Terminals", "Machine"]);
    expect(result.current[0]).toMatchObject({ focused: true, badge: true });
    result.current[0].onPress();
    expect(navigation.navigate).not.toHaveBeenCalled();
    result.current[2].onPress();
    expect(navigation.emit).toHaveBeenLastCalledWith({ type: "tabPress", target: "terminals-key", canPreventDefault: true });
    expect(navigation.navigate).toHaveBeenCalledWith("terminals");
  });

  it("does not navigate when a listener prevents it", async () => {
    const navigation = { emit: jest.fn(() => ({ defaultPrevented: true })), navigate: jest.fn() };
    const { result } = await renderHook(() => useTabItems({ state: { index: 0, routes }, navigation }));
    result.current[1].onPress();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});

describe("machines", () => {
  const machines = [
    { id: "a", name: "Studio", baseUrl: "https://studio.ts.net/x", addedAt: "2026-01-01T00:00:00.000Z" },
    { id: "b", name: "Box", baseUrl: "http://100.64.0.2:7702", addedAt: "2026-01-01T00:00:00.000Z" },
  ];

  it("describes the active machine by its runtime and leaves the others quiet", () => {
    const [studio, box] = machineItems(machines, "a", "open", "host");
    expect(studio).toMatchObject({ selected: true, tone: "success", detail: "Direct access · studio.ts.net" });
    expect(box).toMatchObject({ selected: false, tone: "neutral", detail: "100.64.0.2:7702" });
  });

  it("shows a sandbox and the host it runs on as one computer, selected from either side", () => {
    const sandbox = { id: "s", name: "studio-sandbox", baseUrl: "https://studio-sandbox.ts.net", addedAt: "2026-01-01T00:00:00.000Z" };
    const items = machineItems([sandbox, ...machines], "s", "open", "sandbox", { s: "a" });
    expect(items.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(items[0]).toMatchObject({ name: "Studio", selected: true, detail: "Sandbox · studio.ts.net · with sandbox" });
    expect(items[1]).toMatchObject({ selected: false });
  });

  it("badges only sandboxes", () => {
    expect(switcherBadge("sandbox")).toBe("Sandbox");
    expect(switcherBadge("host")).toBeUndefined();
    expect(switcherBadge(undefined)).toBeUndefined();
  });
});

describe("projects filter", () => {
  const card = (id: string) => ({ id, title: id }) as ProjectCardModel;
  const items = withActivity([card("a"), card("b")], { processes: [], builds: [], runs: [{ projectId: "b" }] as never });

  it("splits projects by whether something runs in them", () => {
    expect(filterProjects(items, "active").map(({ id }) => id)).toEqual(["b"]);
    expect(filterProjects(items, "idle").map(({ id }) => id)).toEqual(["a"]);
    expect(projectFilters(items).map(({ count }) => count)).toEqual([2, 1, 1]);
  });
});

describe("project tints", () => {
  it("hashes like the desktop and moves a taken hue to the next free one", () => {
    const ids = Array.from({ length: 9 }, (_, index) => `project-${index}`);
    const tints = assignProjectTints(ids);
    expect(new Set(tints.values()).size).toBe(9);
    expect(tints.get("project-0")).toBe(hashedTint("project-0"));
    expect(hashedTint("123456789")).toBe(0xcbf43926 % 9);
  });

  it("washes rows only for projects", () => {
    expect(tintWash(0, "graphite")).toBe("#74AFEA0d");
    expect(tintWash(undefined, "graphite")).toBeUndefined();
  });
});
