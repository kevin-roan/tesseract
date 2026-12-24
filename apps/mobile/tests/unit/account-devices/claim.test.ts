import type { AccountApi } from "@/features/account/api/client";
import { claimController } from "@/features/account-devices/api/claim";
import { ClaimError } from "@/features/account-devices/api/errors";
import { claimComputer, connectComputer, forgetClaimedMachines, forgetTailnetClaims } from "@/features/account-devices/services/claim";
import { useClaimsStore } from "@/features/account-devices/store/claims-store";
import { CLAIM_ERRORS } from "@/features/account-devices/utils/content";
import { useHostStore } from "@/features/host-shell/store/host-store";
import { pairSandbox } from "@/features/sandbox/api/pairing";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { isTailnetAvailable, tailnetClaimFetch, tailnetTransport } from "@/features/tailnet";
import { TailnetUnavailableError } from "@/features/tailnet/utils/errors";

import { __dump as dumpSecure, __reset as resetSecure } from "../../mocks/expo-secure-store";
import { __reset as resetKv } from "../../mocks/expo-sqlite-kv-store";
import { jsonResponse } from "../account/fixtures";
import { computersFromProbes, tailnetOwnerId } from "@/features/account-devices/utils/computers";

import { deskComputer, sandboxComputer } from "./fixtures";

const mockHostHealth = jest.fn(async () => ({ hostId: "desk-host" }));

jest.mock("expo-device", () => ({ deviceName: "Dev's iPhone" }));
jest.mock("@/features/tailnet", () => ({
  ...jest.requireActual("@/features/tailnet/utils/errors"),
  isTailnetAvailable: jest.fn(() => true),
  tailnetTransport: { fetch: jest.fn(), WebSocket: jest.fn() },
  tailnetClaimFetch: jest.fn(),
  useTailnetStatus: jest.fn(() => null),
}));
jest.mock("@/features/sandbox/api/pairing", () => ({
  pairSandbox: jest.fn(async (pairing: { baseUrl: string; token: string; name: string }, save: (input: object) => Promise<unknown>) =>
    save({ name: pairing.name, baseUrl: pairing.baseUrl, token: pairing.token, machineKey: `docker:${pairing.name}` }),
  ),
}));
jest.mock("@/features/host-shell/api/client", () => ({
  createHostProbeClient: () => ({ hostHealth: mockHostHealth, listTerminals: async () => [] }),
  getHostClient: jest.fn(),
}));

type Responses = Record<string, Response | Error>;

/** A fetch answering `POST <baseUrl>/v1/auth/claim` per base URL. */
function controllers(responses: Responses) {
  return jest.fn(async (url: string) => {
    const key = Object.keys(responses).find((base) => url === `${base}/v1/auth/claim`);
    const response = key ? responses[key] : new Error(`unexpected ${url}`);
    if (response instanceof Error) throw response;
    return response;
  });
}

function fakeApi() {
  return {
    deviceAssertion: jest.fn(async (_token: string, body: { service: string }) => ({
      assertion: `assert-${body.service}`,
      expiresAt: "2099-01-01T00:00:00.000Z",
    })),
  } as unknown as AccountApi & { deviceAssertion: jest.Mock };
}

const claimed = (token: string, name = "sandbox") => jsonResponse(200, { token, deviceId: `dev-${token}`, name });

const context = ({ api = fakeApi(), ...overrides }: { api?: AccountApi; fetch?: unknown; activate?: boolean } = {}) =>
  ({ ownerId: "acc_1", credentials: { mode: "account" as const, token: "acct-tok", api }, ...overrides }) as Parameters<typeof claimComputer>[1];

beforeEach(() => {
  resetSecure();
  resetKv();
  (isTailnetAvailable as jest.Mock).mockReturnValue(true);
  (pairSandbox as jest.Mock).mockClear();
  useSandboxStore.setState({ sandboxes: [], activeId: null, tokens: {}, hydrated: true });
  useHostStore.setState({ hosts: {}, tokens: {}, workspaces: {}, hydrated: true });
  useClaimsStore.setState({ claims: [], attempts: {}, autoConnectedFor: null, hydrated: true });
});

describe("claimController", () => {
  it("posts the assertion without a bearer and parses the device token", async () => {
    const fetch = controllers({ "http://box:7700": claimed("dt_1") });
    await expect(claimController("http://box:7700/", { assertion: "a.b.c" }, { fetch })).resolves.toEqual({ token: "dt_1", deviceId: "dev-dt_1", name: "sandbox" });
    const [, init] = fetch.mock.calls[0] as unknown as [string, { method: string; headers: Record<string, string>; body: string }];
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBeUndefined();
    expect(JSON.parse(init.body)).toEqual({ assertion: "a.b.c" });
  });

  it("turns controller errors and transport failures into claim errors", async () => {
    const refusal = jsonResponse(404, { error: { code: "claim_disabled", message: "off" } });
    await expect(claimController("http://box:7700", { assertion: "a" }, { fetch: controllers({ "http://box:7700": refusal }) })).rejects.toMatchObject({
      status: 404,
      code: "claim_disabled",
    });
    const old = jsonResponse(404);
    await expect(claimController("http://box:7700", { assertion: "a" }, { fetch: controllers({ "http://box:7700": old }) })).rejects.toMatchObject({ code: "http_404" });
    const down = new TypeError("Network request failed");
    await expect(claimController("http://box:7700", { assertion: "a" }, { fetch: controllers({ "http://box:7700": down }) })).rejects.toMatchObject({ code: "network_error" });
    const odd = jsonResponse(200, { nope: true });
    await expect(claimController("http://box:7700", { assertion: "a" }, { fetch: controllers({ "http://box:7700": odd }) })).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("claimComputer", () => {
  it("claims a sandbox and saves it like a scanned pairing code", async () => {
    const api = fakeApi();
    const fetch = controllers({ "http://sandbox.tesseract.internal:7700": claimed("dt_sbx") });
    const { sandbox, hostShellError } = await claimComputer(sandboxComputer, context({ api, fetch }));

    expect(api.deviceAssertion).toHaveBeenCalledWith("acct-tok", { deviceId: "11", service: "sandbox", clientName: "Dev's iPhone" });
    expect(pairSandbox).toHaveBeenCalledWith(
      { baseUrl: "http://sandbox.tesseract.internal:7700", token: "dt_sbx", name: "sandbox" },
      expect.any(Function),
    );
    expect(hostShellError).toBeNull();
    expect(useSandboxStore.getState()).toMatchObject({ activeId: sandbox.id, tokens: { [sandbox.id]: "dt_sbx" } });
    expect(useClaimsStore.getState().claims).toEqual([
      expect.objectContaining({ nodeId: "11", accountId: "acc_1", service: "sandbox", sandboxId: sandbox.id, deviceId: "dev-dt_sbx" }),
    ]);
  });

  it("claims a computer's host workspace and attaches its host shell to it", async () => {
    const api = fakeApi();
    const fetch = controllers({
      "http://desk.tesseract.internal:7702": claimed("dt_ws", "desk"),
      "http://desk.tesseract.internal:7701": claimed("dt_sh", "desk"),
    });
    const { sandbox } = await claimComputer(deskComputer, context({ api, fetch, activate: false }));

    expect(api.deviceAssertion.mock.calls.map(([, body]) => body.service)).toEqual(["host-workspace", "host-shell"]);
    expect(useSandboxStore.getState().activeId).toBeNull();
    expect(useSandboxStore.getState().tokens[sandbox.id]).toBe("dt_ws");
    expect(useHostStore.getState().hosts[sandbox.id]).toMatchObject({ baseUrl: "http://desk.tesseract.internal:7701", name: "desk" });
    expect(useHostStore.getState().tokens[sandbox.id]).toBe("dt_sh");
    expect(useClaimsStore.getState().claims.map((claim) => claim.service)).toEqual(["host-workspace", "host-shell"]);
  });

  it("keeps the computer when only its host shell refuses", async () => {
    const fetch = controllers({
      "http://desk.tesseract.internal:7702": claimed("dt_ws", "desk"),
      "http://desk.tesseract.internal:7701": new TypeError("Network request failed"),
    });
    const { sandbox, hostShellError } = await claimComputer(deskComputer, context({ fetch }));
    expect(hostShellError).toBeInstanceOf(ClaimError);
    expect(useSandboxStore.getState().sandboxes.map(({ id }) => id)).toEqual([sandbox.id]);
    expect(useHostStore.getState().hosts).toEqual({});
  });

  it("fails without the network library or when the controller refuses", async () => {
    (isTailnetAvailable as jest.Mock).mockReturnValue(false);
    await expect(claimComputer(sandboxComputer, context({ fetch: controllers({}) }))).rejects.toBeInstanceOf(TailnetUnavailableError);

    (isTailnetAvailable as jest.Mock).mockReturnValue(true);
    const refusal = jsonResponse(403, { error: { code: "wrong_account", message: "no" } });
    const fetch = controllers({ "http://sandbox.tesseract.internal:7700": refusal });
    await expect(claimComputer(sandboxComputer, context({ fetch }))).rejects.toMatchObject({ code: "wrong_account" });
    expect(useSandboxStore.getState().sandboxes).toEqual([]);
    expect(useClaimsStore.getState().claims).toEqual([]);
  });
});

describe("connectComputer", () => {
  it("keeps a per-computer error and clears it on success", async () => {
    const refusal = jsonResponse(404, { error: { code: "claim_disabled", message: "off" } });
    const failing = controllers({ "http://sandbox.tesseract.internal:7700": refusal });
    await expect(connectComputer(sandboxComputer, context({ fetch: failing }))).resolves.toBeNull();
    expect(useClaimsStore.getState().attempts["11"]).toEqual({ status: "error", message: CLAIM_ERRORS.claimDisabled });

    const working = controllers({ "http://sandbox.tesseract.internal:7700": claimed("dt_1") });
    await expect(connectComputer(sandboxComputer, context({ fetch: working }))).resolves.not.toBeNull();
    expect(useClaimsStore.getState().attempts).toEqual({});
  });
});

describe("forgetClaimedMachines", () => {
  it("removes claimed computers with their tokens and keeps pairings made by hand", async () => {
    const manual = await useSandboxStore.getState().addSandbox({ name: "Lab", baseUrl: "http://100.64.0.9:7700", token: "manual-tok" });
    const sbx = controllers({ "http://sandbox.tesseract.internal:7700": claimed("dt_sbx") });
    const { sandbox } = await claimComputer(sandboxComputer, context({ fetch: sbx }));
    const shell = controllers({
      "http://desk.tesseract.internal:7702": new TypeError("down"),
      "http://desk.tesseract.internal:7701": claimed("dt_sh", "desk"),
    });
    await expect(claimComputer(deskComputer, context({ fetch: shell }))).rejects.toBeInstanceOf(ClaimError);
    useClaimsStore.getState().record({ nodeId: "12", accountId: "acc_1", service: "host-shell", sandboxId: manual.id, deviceId: "d", claimedAt: "" });
    await useHostStore.getState().pair({ name: "desk", baseUrl: "http://desk:7701", token: "dt_sh" }, manual.id);
    useClaimsStore.getState().markAutoConnected("acc_1");

    await forgetClaimedMachines();

    expect(useSandboxStore.getState().sandboxes.map(({ id }) => id)).toEqual([manual.id]);
    expect(Object.values(dumpSecure())).not.toContain("dt_sbx");
    expect(Object.values(dumpSecure())).toContain("manual-tok");
    expect(useHostStore.getState().hosts[manual.id]).toBeUndefined();
    expect(useClaimsStore.getState()).toMatchObject({ claims: [], autoConnectedFor: null });
    expect(sandbox.id).not.toBe(manual.id);
  });

  it("keeps the claims of the account signing in", async () => {
    const fetch = controllers({ "http://sandbox.tesseract.internal:7700": claimed("dt_sbx") });
    await claimComputer(sandboxComputer, context({ fetch }));
    await forgetClaimedMachines("acc_1");
    expect(useSandboxStore.getState().sandboxes).toHaveLength(1);
    await forgetClaimedMachines("acc_2");
    expect(useSandboxStore.getState().sandboxes).toHaveLength(0);
  });
});

describe("tailnet claims (ADR 0017)", () => {
  const owner = tailnetOwnerId("Me@Example.com");
  const peer = { id: "nA", hostName: "desk", dnsName: "desk.tail1.ts.net.", ips: ["100.100.1.2"], os: "linux", online: true, userLoginName: "me@example.com", tags: [] };
  const hello = (service: "host-workspace" | "host-shell") => ({ service, name: "desk", version: "1" });
  const [desk] = computersFromProbes([{ peer, host: "desk.tail1.ts.net", services: [hello("host-workspace"), hello("host-shell")] }]);
  const tailnetContext = (fetch: unknown) => ({ ownerId: owner, credentials: { mode: "tailnet" as const }, fetch }) as Parameters<typeof claimComputer>[1];

  it("connects the computer when its own sandbox is too old to be claimed", async () => {
    const [merged] = computersFromProbes([
      { peer: { ...peer, id: "nS", hostName: "box" }, host: "box.tail1.ts.net", services: [{ service: "sandbox", name: "box", version: "1", sandboxId: "box" }] },
      { peer, host: "desk.tail1.ts.net", services: [{ ...hello("host-workspace"), localSandbox: "box" }, hello("host-shell")] },
    ]);
    const old = jsonResponse(401, { error: { code: "unauthorized", message: "Missing or invalid credentials" } });
    const fetch = controllers({
      "http://box.tail1.ts.net:7700": old,
      "http://desk.tail1.ts.net:7702": claimed("dt_ws", "desk"),
      "http://desk.tail1.ts.net:7701": claimed("dt_sh", "desk"),
    });
    const { sandbox } = await claimComputer(merged!, tailnetContext(fetch));
    expect(useSandboxStore.getState().sandboxes.map(({ baseUrl }) => baseUrl)).toEqual(["http://desk.tail1.ts.net:7702"]);
    expect(useHostStore.getState().hosts[sandbox.id]).toMatchObject({ baseUrl: "http://desk.tail1.ts.net:7701" });
  });

  it("claims with the tailnet identity instead of an assertion and keeps the claim under the login", async () => {
    const fetch = controllers({
      "http://desk.tail1.ts.net:7702": claimed("dt_ws", "desk"),
      "http://desk.tail1.ts.net:7701": claimed("dt_sh", "desk"),
    });
    const { sandbox } = await claimComputer(desk, tailnetContext(fetch));
    const bodies = fetch.mock.calls.map((call) => JSON.parse((call as unknown as [string, { body: string }])[1].body));
    expect(bodies).toEqual([{ mode: "tailnet" }, { mode: "tailnet" }]);
    expect(useHostStore.getState().tokens[sandbox.id]).toBe("dt_sh");
    expect(useClaimsStore.getState().claims.map((claim) => [claim.nodeId, claim.accountId])).toEqual([
      ["nA", "tailnet:me@example.com"],
      ["nA", "tailnet:me@example.com"],
    ]);
  });

  it("claims a computer's own sandbox on its node, then the host, and keeps them as one computer", async () => {
    const box = { ...peer, id: "nS", hostName: "desk-sandbox", dnsName: "desk-sandbox.tail1.ts.net." };
    const [computer] = computersFromProbes([
      { peer: box, host: "desk-sandbox.tail1.ts.net", services: [{ service: "sandbox", name: "desk-sandbox", version: "1", sandboxId: "desk-sandbox" }] },
      { peer, host: "desk.tail1.ts.net", services: [{ ...hello("host-workspace"), localSandbox: "desk-sandbox" }, hello("host-shell")] },
    ]);
    const fetch = controllers({
      "http://desk-sandbox.tail1.ts.net:7700": claimed("dt_sbx", "desk-sandbox"),
      "http://desk.tail1.ts.net:7702": claimed("dt_ws", "desk"),
      "http://desk.tail1.ts.net:7701": claimed("dt_sh", "desk"),
    });
    const { sandbox: workspace } = await claimComputer(computer!, tailnetContext(fetch));
    const local = useSandboxStore.getState().sandboxes.find(({ baseUrl }) => baseUrl === "http://desk-sandbox.tail1.ts.net:7700");
    expect(local).toBeDefined();
    expect(useSandboxStore.getState().activeId).toBe(workspace.id);
    expect(useHostStore.getState().workspaces).toEqual({ [local!.id]: workspace.id });
    expect(useHostStore.getState().tokens[workspace.id]).toBe("dt_sh");
  });

  it("posts tailnet claims from the node itself, never through the loopback forward transport", async () => {
    const fetch = controllers({ "http://desk.tail1.ts.net:7702": claimed("dt_ws", "desk"), "http://desk.tail1.ts.net:7701": claimed("dt_sh", "desk") });
    (tailnetClaimFetch as jest.Mock).mockImplementation(fetch);
    await claimComputer(desk, { ownerId: owner, credentials: { mode: "tailnet" } });
    expect(tailnetClaimFetch).toHaveBeenCalledTimes(2);
    expect(tailnetTransport.fetch).not.toHaveBeenCalled();
  });

  it("signing out of Tailscale forgets only the tailnet claims", async () => {
    await claimComputer(sandboxComputer, context({ fetch: controllers({ "http://sandbox.tesseract.internal:7700": claimed("dt_sbx") }) }));
    await claimComputer(desk, tailnetContext(controllers({ "http://desk.tail1.ts.net:7702": claimed("dt_ws", "desk"), "http://desk.tail1.ts.net:7701": new TypeError("down") })));
    expect(useSandboxStore.getState().sandboxes).toHaveLength(2);

    await forgetClaimedMachines("acc_2");
    expect(useSandboxStore.getState().sandboxes).toHaveLength(1);
    expect(useClaimsStore.getState().claims.map((claim) => claim.accountId)).toEqual([owner]);

    await forgetTailnetClaims();
    expect(useSandboxStore.getState().sandboxes).toHaveLength(0);
    expect(Object.values(dumpSecure())).not.toContain("dt_ws");
  });
});
