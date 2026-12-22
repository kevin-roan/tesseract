import { selectHost, selectHostOwner, selectHostToken, useHostStore } from "@/features/host-shell/store/host-store";
import { HOST_STORE_NAME, LEGACY_HOST_TOKEN_KEY } from "@/features/host-shell/utils/constants";
import { hostTokenKey } from "@/features/host-shell/utils/pairing";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { __dump as dumpSecure, __reset as resetSecure, setItemAsync } from "../../mocks/expo-secure-store";
import { __dump as dumpKv, __reset as resetKv, __seed as seedKv } from "../../mocks/expo-sqlite-kv-store";

const HOST = { name: "Desk", baseUrl: "http://100.64.0.1:7701", addedAt: "2026-10-03T10:00:00.000Z" };
const OTHER = { name: "Lab", baseUrl: "http://100.64.0.2:7701", addedAt: "2026-10-04T10:00:00.000Z" };
const sandbox = (id: string) => ({ id, name: id, baseUrl: `http://${id}.ts.net`, addedAt: "2026-10-01T10:00:00.000Z" });

beforeEach(async () => {
  resetSecure();
  resetKv();
  useSandboxStore.setState({ sandboxes: [sandbox("sbx_a"), sandbox("sbx_b")], activeId: "sbx_a", tokens: {}, hydrated: true });
  useHostStore.setState({ hosts: {}, workspaces: {}, tokens: {}, hydrated: false });
});

afterEach(() => {
  jest.restoreAllMocks();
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

  it("pairs the host shell of another computer than the active one", async () => {
    await useHostStore.getState().pair({ name: OTHER.name, baseUrl: OTHER.baseUrl, token: "token-b" }, "sbx_b");
    expect(useHostStore.getState().hosts.sbx_b).toMatchObject({ name: OTHER.name, baseUrl: OTHER.baseUrl });
    expect(useHostStore.getState().hosts.sbx_a).toBeUndefined();
    expect(dumpSecure()[hostTokenKey("sbx_b")]).toBe("token-b");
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

  it("forgets the token when unpairing", async () => {
    await pairDesk();
    await useHostStore.getState().unpair();
    expect(useHostStore.getState()).toMatchObject({ hosts: {}, tokens: {} });
    expect(dumpSecure()[hostTokenKey("sbx_a")]).toBeUndefined();
  });

  it("unpairs the host both sides of one computer share", async () => {
    await pairDesk();
    useHostStore.getState().linkWorkspace("sbx_a", "sbx_b");
    useSandboxStore.getState().setActive("sbx_b");
    await useHostStore.getState().unpair();
    expect(useHostStore.getState().hosts).toEqual({});
    expect(dumpSecure()[hostTokenKey("sbx_a")]).toBeUndefined();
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

});
