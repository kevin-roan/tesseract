import { describe, expect, it } from "vitest";
import type { ConnectionConfig, ConnectionInput } from "../../shared/contracts/connection";
import type { ConfigData } from "../config";
import { adoptDirect, directMachineUrl, directNotice, dismissDirectNotice, savedLocalConnection, isDirectConnection } from "./direct";
import { findMachine, listMachines, storeMachine } from "./machines";
import { fileConnection } from "./token-vault";

const DIRECT: ConnectionInput = { apiUrl: "http://100.64.0.9:7702", token: "direct", name: "arch (host)", pairingUrl: "http://100.64.0.9:7702" };
const SANDBOX: ConnectionInput = { apiUrl: "http://172.18.0.2:7700", token: "box", name: null };
const REMOTE: ConnectionInput = { apiUrl: "https://office.ts.net", token: "remote", name: "office" };
const store = (data: ConfigData, input: ConnectionInput, local: boolean) => storeMachine(data, input, { activate: true, local, sealWith: null });

function adopt(data: ConfigData, input: ConnectionInput = DIRECT, localSandbox: ConnectionConfig | null = null): ConfigData {
  return adoptDirect(data, input, { active: fileConnection(data, null), localSandbox, cipher: null, sealWith: null });
}

describe("adoptDirect", () => {
  it("becomes the connection when there is none", () => {
    const data = adopt({ zoom: 1 });
    expect(fileConnection(data, null)).toMatchObject({ apiUrl: DIRECT.apiUrl, token: "direct" });
    expect(listMachines(data, fileConnection(data, null))).toMatchObject([{ id: DIRECT.apiUrl, local: true, direct: true, active: true, name: null }]);
    expect(data.zoom).toBe(1);
  });

  it("asks for a notice only when it took over from the local sandbox, once", () => {
    const moved = adopt(store({}, SANDBOX, true));
    expect(directNotice(moved)).toBe(SANDBOX.apiUrl);
    expect(directNotice(adopt(moved))).toBe(SANDBOX.apiUrl);
    const dismissed = dismissDirectNotice(moved);
    expect(directNotice(adopt(dismissed))).toBeNull();
    expect(directNotice(adopt({}))).toBeNull();
    expect(directNotice(adopt(store({}, REMOTE, false)))).toBeNull();
    expect(directNotice(adopt(adopt({}), { ...DIRECT, apiUrl: "http://127.0.0.1:7702" }))).toBeNull();
  });

  it("stays on the sandbox after switching back, also with a new bind address", () => {
    let data = dismissDirectNotice(store(adopt(store({}, SANDBOX, true)), SANDBOX, true));
    for (const apiUrl of [DIRECT.apiUrl, "http://127.0.0.1:7702", DIRECT.apiUrl]) data = adopt(JSON.parse(JSON.stringify(data)) as ConfigData, { ...DIRECT, apiUrl });
    expect(fileConnection(data, null)).toMatchObject({ apiUrl: SANDBOX.apiUrl, token: "box" });
    expect(directNotice(data)).toBeNull();
  });

  it("never replaces a connection whose sealed token can't be read, and keeps the entry", () => {
    const sealed = { url: REMOTE.apiUrl, name: "office", tokenSealed: "opaque", machines: [{ url: REMOTE.apiUrl, name: "office", tokenSealed: "opaque" }] };
    const data = adoptDirect(sealed, DIRECT, { active: null, localSandbox: null, cipher: null, sealWith: null });
    expect(data).toMatchObject({ url: REMOTE.apiUrl, name: "office", tokenSealed: "opaque" });
    expect(data.token).toBeUndefined();
    expect(data.machines).toContainEqual({ url: REMOTE.apiUrl, name: "office", tokenSealed: "opaque" });
    const discovered: ConnectionConfig = { ...SANDBOX, name: null, pairingUrl: null, source: "docker" };
    expect(adoptDirect(sealed, DIRECT, { active: discovered, localSandbox: discovered, cipher: null, sealWith: null }).url).toBe(REMOTE.apiUrl);
  });

  it("keeps the raw sealed token and the name of the sandbox it takes over from", () => {
    const cipher = { available: () => true, seal: (plain: string) => `s:${plain}`, unseal: (sealed: string) => sealed.slice(2) };
    const data = { url: SANDBOX.apiUrl, name: "Box", tokenSealed: "s:box" };
    const local: ConnectionConfig = { ...SANDBOX, name: null, pairingUrl: null, source: "docker" };
    const moved = adoptDirect(data, DIRECT, { active: fileConnection(data, cipher), localSandbox: local, cipher, sealWith: cipher });
    expect(moved.url).toBe(DIRECT.apiUrl);
    expect(moved.machines).toContainEqual({ url: SANDBOX.apiUrl, name: "Box", tokenSealed: "s:box", local: true });
  });

  it("does not take a loopback tunnel for the local sandbox", () => {
    const tunnel = { apiUrl: "http://127.0.0.1:9000", token: "far", name: "far box" };
    const data = adopt(store({}, tunnel, false));
    expect(fileConnection(data, null)).toMatchObject({ apiUrl: tunnel.apiUrl, name: "far box" });
    expect(directNotice(data)).toBeNull();
    const found: ConnectionConfig = { ...tunnel, pairingUrl: null, source: "docker" };
    const later = adopt(data, DIRECT, found);
    expect(fileConnection(later, null)?.apiUrl).toBe(DIRECT.apiUrl);
    expect(findMachine(later, tunnel.apiUrl, null)?.name).toBe("far box");
  });

  it("finds the local sandbox by its id only", () => {
    const local: ConnectionConfig = { ...SANDBOX, name: null, pairingUrl: null, source: "docker" };
    const data = store({}, { ...REMOTE, apiUrl: "http://127.0.0.1:9000" }, true);
    expect(savedLocalConnection(data, "http://127.0.0.1:9000", local, null)?.token).toBe("remote");
    expect(savedLocalConnection(data, SANDBOX.apiUrl, local, null)?.token).toBe("box");
    expect(savedLocalConnection(data, "http://127.0.0.1:1", local, null)).toBeNull();
  });

  it("is idempotent", () => {
    const once = adopt(store({}, SANDBOX, true));
    expect(adopt(once)).toEqual(once);
  });

  it("takes over from the local sandbox once and keeps the sandbox saved", () => {
    const moved = adopt(store({}, SANDBOX, true));
    expect(fileConnection(moved, null)?.apiUrl).toBe(DIRECT.apiUrl);
    expect(findMachine(moved, SANDBOX.apiUrl, null)?.token).toBe("box");
    const back = store(moved, SANDBOX, true);
    expect(fileConnection(adopt(back), null)?.apiUrl).toBe(SANDBOX.apiUrl);
  });

  it("keeps a sandbox that was only stored as the connection", () => {
    const local: ConnectionConfig = { apiUrl: "http://127.0.0.1:7700", token: "box", name: null, pairingUrl: null, source: "docker" };
    const data = adopt({ url: "http://127.0.0.1:7700", token: "box" }, DIRECT, local);
    expect(findMachine(data, "http://127.0.0.1:7700", null)?.token).toBe("box");
  });

  it("recognises a sandbox that only discovery knows to be local", () => {
    const data = store({}, SANDBOX, false);
    expect(fileConnection(adopt(data, DIRECT, { ...SANDBOX, name: null, pairingUrl: null, source: "docker" }), null)?.apiUrl).toBe(DIRECT.apiUrl);
  });

  it("never moves a remote selection or an environment connection", () => {
    const data = adopt(store({}, REMOTE, false));
    expect(fileConnection(data, null)).toMatchObject({ apiUrl: REMOTE.apiUrl, token: "remote" });
    expect(findMachine(data, REMOTE.apiUrl, null)?.name).toBe("office");
    const env: ConnectionConfig = { ...SANDBOX, name: null, pairingUrl: null, source: "env" };
    const untouched = adoptDirect({}, DIRECT, { active: env, localSandbox: null, cipher: null, sealWith: null });
    expect(fileConnection(untouched, null)).toBeNull();
  });

  it("follows a new bind address and token without a second machine", () => {
    const loopback = { ...DIRECT, apiUrl: "http://127.0.0.1:7702", pairingUrl: "http://127.0.0.1:7702" };
    const moved = adopt(adopt({}, loopback), { ...DIRECT, token: "rotated" });
    expect(listMachines(moved, fileConnection(moved, null)).map((item) => item.id)).toEqual([DIRECT.apiUrl]);
    expect(fileConnection(moved, null)).toMatchObject({ apiUrl: DIRECT.apiUrl, token: "rotated" });
  });

  it("keeps the direct flag and a custom name across saves", () => {
    const data = store(adopt({}), DIRECT, true);
    expect(directMachineUrl(data)).toBe(DIRECT.apiUrl);
    expect(isDirectConnection(data, fileConnection(data, null))).toBe(true);
    const named = { ...data, machines: (data.machines as ConfigData[]).map((item) => ({ ...item, name: "Desk" })) };
    expect(listMachines(adopt(named), null)[0]?.name).toBe("Desk");
  });
});
