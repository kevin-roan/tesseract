import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react-native";

import { syncWorkspace } from "@/features/host-shell/hooks/use-host-workspace-sync";
import { useHostStore, selectWorkspaceId } from "@/features/host-shell/store/host-store";
import { folderName, gitSummary, workspaceEntries } from "@/features/host-shell/utils/workspace";
import { SandboxScope } from "@/features/sandbox/hooks/sandbox-scope";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { __reset as resetSecure } from "../../mocks/expo-secure-store";
import { __reset as resetKv } from "../../mocks/expo-sqlite-kv-store";

const sandbox = (id: string, baseUrl = `http://${id}.ts.net`) => ({ id, name: id, baseUrl, addedAt: "2026-10-01T10:00:00.000Z" });
const ACCESS = { url: "http://100.64.0.1:7702", token: "ws", name: "pc (host)", projects: [] };

beforeEach(() => {
  resetSecure();
  resetKv();
  useSandboxStore.setState({ sandboxes: [sandbox("sbx_a")], activeId: "sbx_a", tokens: { sbx_a: "a" }, hydrated: true });
  useHostStore.setState({ hosts: {}, tokens: {}, workspaces: {}, hydrated: true });
});

describe("host workspace utils", () => {
  test("folderName and gitSummary", () => {
    expect(folderName("/home/me/northwind-monorepo/")).toBe("northwind-monorepo");
    expect(gitSummary("Updating 1..2\nFast-forward\n 2 files changed\n", "none")).toBe("2 files changed");
    expect(gitSummary("  \n", "Already up to date")).toBe("Already up to date");
  });

  test("workspaceEntries finds the same computer by URL or token, the active one first", () => {
    const sandboxes = [sandbox("other"), sandbox("serve", "https://pc.ts.net"), sandbox("ip", `${ACCESS.url}/`)];
    const tokens = { other: "x", serve: ACCESS.token, ip: "old" };
    expect(workspaceEntries({ sandboxes, tokens, activeId: "ip" }, ACCESS, "serve").map(({ id }) => id)).toEqual(["ip", "serve"]);
    expect(workspaceEntries({ sandboxes: [sandbox("other")], tokens, activeId: null }, ACCESS, null)).toEqual([]);
  });
});

describe("pairing the host workspace", () => {
  test("adds the workspace without switching the active sandbox and links it to that sandbox", async () => {
    const workspace = await useSandboxStore.getState().addSandbox({ name: ACCESS.name, baseUrl: ACCESS.url, token: ACCESS.token }, { activate: false });
    expect(useSandboxStore.getState().activeId).toBe("sbx_a");
    useHostStore.getState().linkWorkspace("sbx_a", workspace.id);
    expect(selectWorkspaceId(useHostStore.getState(), "sbx_a")).toBe(workspace.id);
    await useHostStore.getState().forget("sbx_a");
    expect(selectWorkspaceId(useHostStore.getState(), "sbx_a")).toBeNull();
  });

  test("SandboxScope points the screen's client at the workspace", async () => {
    useSandboxStore.setState({
      sandboxes: [sandbox("sbx_a"), sandbox("sbx_ws", ACCESS.url)],
      tokens: { sbx_a: "a", sbx_ws: "ws" },
    });
    const active = await renderHook(() => useSandboxClient());
    expect(active.result.current.client?.baseUrl).toBe("http://sbx_a.ts.net");
    const wrapper = ({ children }: { children: ReactNode }) => <SandboxScope id="sbx_ws">{children}</SandboxScope>;
    const scoped = await renderHook(() => useSandboxClient(), { wrapper });
    expect(scoped.result.current.sandbox?.id).toBe("sbx_ws");
    expect(scoped.result.current.client?.baseUrl).toBe(ACCESS.url);
  });
});

describe("syncWorkspace", () => {
  const ids = () => useSandboxStore.getState().sandboxes.map(({ id }) => id);

  test("adds the computer once when two screens sync together", async () => {
    await Promise.all([syncWorkspace("sbx_a", ACCESS), syncWorkspace("sbx_a", ACCESS)]);
    expect(ids()).toHaveLength(2);
    expect(selectWorkspaceId(useHostStore.getState(), "sbx_a")).toBe(ids()[1]);
  });

  test("reuses a direct-access machine paired under another address and keeps its name", async () => {
    useSandboxStore.setState({ sandboxes: [sandbox("sbx_a"), sandbox("direct", "https://pc.ts.net:8444")], tokens: { sbx_a: "a", direct: ACCESS.token } });
    await syncWorkspace("sbx_a", ACCESS);
    expect(ids()).toEqual(["sbx_a", "direct"]);
    expect(useSandboxStore.getState().sandboxes[1]).toMatchObject({ name: "direct", baseUrl: "https://pc.ts.net:8444" });
    expect(selectWorkspaceId(useHostStore.getState(), "sbx_a")).toBe("direct");
  });

  test("does not add or link a machine to itself when it is the active one", async () => {
    useSandboxStore.setState({ sandboxes: [sandbox("direct", "https://pc.ts.net")], activeId: "direct", tokens: { direct: ACCESS.token } });
    await syncWorkspace("direct", ACCESS);
    expect(ids()).toEqual(["direct"]);
    expect(selectWorkspaceId(useHostStore.getState(), "direct")).toBeNull();
  });

  test("merges duplicates an earlier version added, keeping the active one", async () => {
    useSandboxStore.setState({
      sandboxes: [sandbox("sbx_a"), sandbox("dup", ACCESS.url), sandbox("direct", "https://pc.ts.net")],
      activeId: "direct",
      tokens: { sbx_a: "a", dup: ACCESS.token, direct: ACCESS.token },
    });
    await syncWorkspace("sbx_a", ACCESS);
    expect(ids()).toEqual(["sbx_a", "direct"]);
    expect(useSandboxStore.getState().activeId).toBe("direct");
  });

  test("a rotated token updates the paired entry", async () => {
    useSandboxStore.setState({ sandboxes: [sandbox("sbx_a"), sandbox("ws", ACCESS.url)], tokens: { sbx_a: "a", ws: "old" } });
    await syncWorkspace("sbx_a", ACCESS);
    expect(ids()).toEqual(["sbx_a", "ws"]);
    expect(useSandboxStore.getState().tokens.ws).toBe(ACCESS.token);
  });
});
