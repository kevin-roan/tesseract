import { AppState } from "react-native";

import { useHostSessionStore } from "@/features/host-shell/store/host-session-store";
import { selectHost, selectHostOwner, selectHostToken, useHostStore } from "@/features/host-shell/store/host-store";
import { HOST_STORE_NAME, LEGACY_HOST_TOKEN_KEY } from "@/features/host-shell/utils/constants";
import { hostSessionKey, hostTokenKey } from "@/features/host-shell/utils/pairing";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { __dump as dumpSecure, __reset as resetSecure, setItemAsync } from "../../mocks/expo-secure-store";
import { __dump as dumpKv, __reset as resetKv, __seed as seedKv } from "../../mocks/expo-sqlite-kv-store";

const HOST = { name: "Desk", baseUrl: "http://100.64.0.1:7701", addedAt: "2026-10-03T10:00:00.000Z" };
const OTHER = { name: "Lab", baseUrl: "http://100.64.0.2:7701", addedAt: "2026-10-04T10:00:00.000Z" };
const sandbox = (id: string) => ({ id, name: id, baseUrl: `http://${id}.ts.net`, addedAt: "2026-10-01T10:00:00.000Z" });

const flush = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(async () => {
  useHostSessionStore.getState().clear();
  await flush();
  resetSecure();
  resetKv();
  useSandboxStore.setState({ sandboxes: [sandbox("sbx_a"), sandbox("sbx_b")], activeId: "sbx_a", tokens: {}, hydrated: true });
  useHostStore.setState({ hosts: {}, workspaces: {}, tokens: {}, hydrated: false });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

describe("host session store", () => {
  it("keeps a live session in memory and drops it when it expires", () => {
    jest.useFakeTimers();
    useHostSessionStore.getState().start({ session: "hss_1", expiresAt: inMinutes(15) });
    expect(useHostSessionStore.getState().current?.session).toBe("hss_1");

    jest.advanceTimersByTime(15 * 60_000);
    expect(useHostSessionStore.getState().current).toBeNull();
  });

  it("ignores an already expired session", () => {
    useHostSessionStore.getState().start({ session: "hss_old", expiresAt: inMinutes(-1) });
    expect(useHostSessionStore.getState().current).toBeNull();
  });

  it("stays unlocked when the app goes to the background", () => {
    const listen = jest.spyOn(AppState, "addEventListener");
    useHostSessionStore.getState().start({ session: "hss_1", expiresAt: inMinutes(600) });
    expect(listen).not.toHaveBeenCalled();
    expect(useHostSessionStore.getState().current?.session).toBe("hss_1");
  });

  it("keeps the session in the secure store for the active sandbox and forgets it on clear", async () => {
    const session = { session: "hss_1", expiresAt: inMinutes(600) };
    useHostSessionStore.getState().start(session);
    await flush();
    expect(JSON.parse(dumpSecure()[hostSessionKey("sbx_a")] ?? "null")).toEqual(session);

    useHostSessionStore.getState().clear();
    await flush();
    expect(dumpSecure()[hostSessionKey("sbx_a")]).toBeUndefined();
  });

  it("restores a kept session after a restart, but not an expired one or another sandbox's", async () => {
    await setItemAsync(hostSessionKey("sbx_a"), JSON.stringify({ session: "hss_kept", expiresAt: inMinutes(300) }));
    await useHostSessionStore.getState().restore("sbx_b");
    expect(useHostSessionStore.getState().current).toBeNull();
    await useHostSessionStore.getState().restore("sbx_a");
    expect(useHostSessionStore.getState().current?.session).toBe("hss_kept");

    useHostSessionStore.getState().clear();
    await flush();
    await setItemAsync(hostSessionKey("sbx_a"), JSON.stringify({ session: "hss_old", expiresAt: inMinutes(-1) }));
    await useHostSessionStore.getState().restore("sbx_a");
    await flush();
    expect(useHostSessionStore.getState().current).toBeNull();
    expect(dumpSecure()[hostSessionKey("sbx_a")]).toBeUndefined();
  });
});

describe("host store", () => {
  const pairDesk = () => useHostStore.getState().pair({ name: HOST.name, baseUrl: HOST.baseUrl, token: "host-token" });

  it("keeps the token in the secure store, keyed by sandbox, and only the host in the list storage", async () => {
    await pairDesk();
    expect(dumpSecure()[hostTokenKey("sbx_a")]).toBe("host-token");
    const persisted = dumpKv()[HOST_STORE_NAME] ?? "";
    expect(persisted).toContain(HOST.baseUrl);
    expect(persisted).toContain("sbx_a");
    expect(persisted).not.toContain("host-token");
  });

  it("pairs the host shell of another computer than the active one, keeping the active session", async () => {
    useHostSessionStore.getState().start({ session: "hss_live", expiresAt: inMinutes(30) });
    await useHostStore.getState().pair({ name: OTHER.name, baseUrl: OTHER.baseUrl, token: "token-b" }, "sbx_b");
    expect(useHostStore.getState().hosts.sbx_b).toMatchObject({ name: OTHER.name, baseUrl: OTHER.baseUrl });
    expect(useHostStore.getState().hosts.sbx_a).toBeUndefined();
    expect(dumpSecure()[hostTokenKey("sbx_b")]).toBe("token-b");
    expect(useHostSessionStore.getState().current?.session).toBe("hss_live");
  });

  it("hydrates the hosts and their tokens", async () => {
    seedKv(HOST_STORE_NAME, JSON.stringify({ state: { hosts: { sbx_a: HOST, sbx_b: OTHER } }, version: 2 }));
    await setItemAsync(hostTokenKey("sbx_a"), "token-a");
    await setItemAsync(hostTokenKey("sbx_b"), "token-b");
    await useHostStore.getState().hydrate();
    expect(useHostStore.getState()).toMatchObject({
      hosts: { sbx_a: HOST, sbx_b: OTHER },
      tokens: { sbx_a: "token-a", sbx_b: "token-b" },
      hydrated: true,
    });
  });

  it("takes up the active sandbox's kept host session while hydrating", async () => {
    seedKv(HOST_STORE_NAME, JSON.stringify({ state: { hosts: { sbx_a: HOST } }, version: 2 }));
    await setItemAsync(hostTokenKey("sbx_a"), "token-a");
    await setItemAsync(hostSessionKey("sbx_a"), JSON.stringify({ session: "hss_kept", expiresAt: inMinutes(300) }));
    await useHostStore.getState().hydrate();
    expect(useHostSessionStore.getState().current?.session).toBe("hss_kept");
  });

  it("migrates the single host and its token to the sandbox active at migration time", async () => {
    useSandboxStore.setState({ activeId: "sbx_b" });
    seedKv(HOST_STORE_NAME, JSON.stringify({ state: { host: HOST }, version: 1 }));
    await setItemAsync(LEGACY_HOST_TOKEN_KEY, "host-token");
    await useHostStore.getState().hydrate();
    expect(useHostStore.getState()).toMatchObject({ hosts: { sbx_b: HOST }, tokens: { sbx_b: "host-token" } });
    expect(dumpSecure()[hostTokenKey("sbx_b")]).toBe("host-token");
    expect(dumpSecure()[LEGACY_HOST_TOKEN_KEY]).toBeUndefined();
  });

  it("migrates to the first sandbox when none is active, and drops the host without sandboxes", async () => {
    useSandboxStore.setState({ activeId: null });
    seedKv(HOST_STORE_NAME, JSON.stringify({ state: { host: HOST }, version: 1 }));
    await useHostStore.getState().hydrate();
    expect(useHostStore.getState().hosts).toEqual({ sbx_a: HOST });

    resetKv();
    useSandboxStore.setState({ sandboxes: [], activeId: null });
    useHostStore.setState({ hosts: {}, tokens: {}, hydrated: false });
    seedKv(HOST_STORE_NAME, JSON.stringify({ state: { host: HOST }, version: 1 }));
    await setItemAsync(LEGACY_HOST_TOKEN_KEY, "host-token");
    await useHostStore.getState().hydrate();
    expect(useHostStore.getState().hosts).toEqual({});
    expect(dumpSecure()[LEGACY_HOST_TOKEN_KEY]).toBeUndefined();
  });

  it("pairs and unpairs the host of the active sandbox only", async () => {
    await pairDesk();
    useSandboxStore.getState().setActive("sbx_b");
    await useHostStore.getState().pair({ name: OTHER.name, baseUrl: OTHER.baseUrl, token: "token-b" });
    expect(useHostStore.getState().hosts).toMatchObject({ sbx_a: { baseUrl: HOST.baseUrl }, sbx_b: { baseUrl: OTHER.baseUrl } });

    await useHostStore.getState().unpair();
    expect(Object.keys(useHostStore.getState().hosts)).toEqual(["sbx_a"]);
    expect(useHostStore.getState().tokens).toEqual({ sbx_a: "host-token" });
    expect(dumpSecure()[hostTokenKey("sbx_b")]).toBeUndefined();
    expect(dumpSecure()[hostTokenKey("sbx_a")]).toBe("host-token");
  });

  it("refuses to pair without a sandbox", async () => {
    useSandboxStore.setState({ sandboxes: [], activeId: null });
    await expect(pairDesk()).rejects.toThrow("Pair a sandbox first");
  });

  it("forgets the token and the session when unpairing", async () => {
    await pairDesk();
    useHostSessionStore.getState().start({ session: "hss_1", expiresAt: inMinutes(15) });
    await useHostStore.getState().unpair();
    expect(useHostStore.getState()).toMatchObject({ hosts: {}, tokens: {} });
    expect(dumpSecure()[hostTokenKey("sbx_a")]).toBeUndefined();
    expect(useHostSessionStore.getState().current).toBeNull();
  });

  it("locks the host session when the active sandbox changes", async () => {
    const fetchSpy = jest.spyOn(global, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
    await pairDesk();
    useHostSessionStore.getState().start({ session: "hss_1", expiresAt: inMinutes(15) });
    useSandboxStore.getState().setActive("sbx_a");
    expect(useHostSessionStore.getState().current).not.toBeNull();
    useSandboxStore.getState().setActive("sbx_b");
    expect(useHostSessionStore.getState().current).toBeNull();
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain(HOST.baseUrl);
  });

  it("drops the pairing of a removed sandbox", async () => {
    await pairDesk();
    await useHostStore.getState().forget("sbx_a");
    expect(useHostStore.getState()).toMatchObject({ hosts: {}, tokens: {} });
    expect(dumpSecure()[hostTokenKey("sbx_a")]).toBeUndefined();
  });

  it("finds the host of a computer from either side, sandbox or direct access", async () => {
    await pairDesk();
    useHostStore.getState().linkWorkspace("sbx_a", "sbx_b");
    const state = useHostStore.getState();
    expect(selectHostOwner(state, "sbx_a")).toBe("sbx_a");
    expect(selectHostOwner(state, "sbx_b")).toBe("sbx_a");
    expect(selectHost(state, "sbx_b")).toMatchObject({ baseUrl: HOST.baseUrl });
    expect(selectHostToken(state, "sbx_b")).toBe("host-token");
    expect(selectHostOwner(state, "sbx_c")).toBeNull();
    expect(selectHostOwner(state, null)).toBeNull();

    useHostStore.setState({ hosts: { sbx_b: OTHER }, tokens: { sbx_b: "token-b" } });
    expect(selectHostOwner(useHostStore.getState(), "sbx_a")).toBe("sbx_b");
  });

  it("keeps the host session when switching between the sides of one computer, and unpairs the shared host", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
    await pairDesk();
    useHostStore.getState().linkWorkspace("sbx_a", "sbx_b");
    useHostSessionStore.getState().start({ session: "hss_1", expiresAt: inMinutes(15) });
    useSandboxStore.getState().setActive("sbx_b");
    expect(useHostSessionStore.getState().current?.session).toBe("hss_1");

    await useHostStore.getState().unpair();
    expect(useHostStore.getState().hosts).toEqual({});
    expect(dumpSecure()[hostTokenKey("sbx_a")]).toBeUndefined();
  });
});
