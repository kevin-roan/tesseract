import { DEFAULT_PORT, HOST_SHELL_PORT, HOST_WORKSPACE_PORT } from "@tesseract/protocol";

import { ClaimError, describeClaimError } from "@/features/account-devices/api/errors";
import {
  autoConnectTarget,
  baseUrlOf,
  claimClientName,
  claimPlan,
  computerHost,
  computersFromProbes,
  computersOf,
  isTailnetOwner,
  sortComputers,
  tailnetOwnerId,
} from "@/features/account-devices/utils/computers";
import { CLAIM_ERRORS, COMPUTERS_COPY } from "@/features/account-devices/utils/content";
import { computerRows } from "@/features/account-devices/utils/view";
import { AccountApiError } from "@/features/account/api/errors";
import { ACCOUNT_ERRORS } from "@/features/account/utils/content";
import { TailnetUnavailableError } from "@/features/tailnet/utils/errors";

import { SUFFIX, deskComputer, deskNode, offlineComputer, offlineServer, phoneNode, sandboxComputer, sandboxNode } from "./fixtures";

const saved = { id: "sbx_1", name: "sandbox", baseUrl: "http://sandbox.tesseract.internal:7700", addedAt: "2026-11-01T00:00:00.000Z" };

describe("claim plans", () => {
  it("claims the sandbox controller, or the host workspace then the optional host shell", () => {
    expect(claimPlan("sandbox")).toEqual([{ service: "sandbox", port: DEFAULT_PORT, required: true }]);
    expect(claimPlan("desktop").map((step) => [step.service, step.port, step.required])).toEqual([
      ["host-workspace", HOST_WORKSPACE_PORT, true],
      ["host-shell", HOST_SHELL_PORT, false],
    ]);
    expect(claimPlan("server")).toEqual(claimPlan("desktop"));
    expect(claimPlan("mobile")).toEqual([]);
    expect(claimPlan(null)).toEqual([]);
  });

  it("lists computers only, online desktops before sandboxes unless the sandbox feature is on", () => {
    expect(computersOf([offlineServer, deskNode, phoneNode, sandboxNode], null).map((computer) => computer.id)).toEqual(["12", "11", "14"]);
    expect(sortComputers([deskComputer, sandboxComputer, offlineComputer], true).map((computer) => computer.id)).toEqual(["11", "12", "14"]);
  });

  it("auto-connects the first online desktop (sandbox with the feature on), else the first online computer", () => {
    expect(autoConnectTarget(computersOf([deskNode, sandboxNode], null))?.id).toBe("12");
    expect(autoConnectTarget([sandboxComputer, deskComputer], true)?.id).toBe("11");
    expect(autoConnectTarget([sandboxComputer, offlineComputer])?.id).toBe("11");
    expect(autoConnectTarget([offlineComputer])).toBeNull();
  });
});

describe("tailnet computers", () => {
  const peer = { id: "n1", hostName: "box", dnsName: "box.tail1.ts.net.", ips: ["100.100.0.1"], os: "linux", online: true, userLoginName: "me@x", tags: [] };
  const hello = (service: "sandbox" | "host-shell" | "host-workspace", name = "Box") => ({ service, name, version: "1" });

  it("makes a sandbox and a host computer from the controllers that answered, with only the steps that exist", () => {
    const [host, sandbox] = computersFromProbes([
      { peer, host: "box.tail1.ts.net", services: [hello("sandbox", "sandbox"), hello("host-workspace")] },
    ]);
    expect(sandbox).toMatchObject({ id: "n1#sandbox", kind: "sandbox", hostname: "box", accountDeviceId: null });
    expect(host).toMatchObject({ id: "n1#host", kind: "desktop", hostname: "Box" });
    expect(host.steps.map((step) => step.service)).toEqual(["host-workspace"]);

    const [desk] = computersFromProbes([{ peer, host: "box.tail1.ts.net", services: [hello("host-workspace"), hello("host-shell")] }]);
    expect(desk.id).toBe("n1");
    expect(desk.steps.map((step) => step.service)).toEqual(["host-workspace", "host-shell"]);
    expect(computersFromProbes([{ peer, host: "box", services: [hello("host-shell")] }])).toEqual([]);
  });

  it("keys tailnet claims by login, apart from account ids", () => {
    expect(tailnetOwnerId("Me@Example.com")).toBe("tailnet:me@example.com");
    expect(isTailnetOwner(tailnetOwnerId("a"))).toBe(true);
    expect(isTailnetOwner("acc_1")).toBe(false);
  });
});

describe("computer addresses", () => {
  it("uses the MagicDNS name, then hostname plus suffix, then the IPv4 address", () => {
    expect(baseUrlOf(computerHost(sandboxNode, null), DEFAULT_PORT)).toBe("http://sandbox.tesseract.internal:7700");
    expect(baseUrlOf(computerHost(deskNode, `${SUFFIX}.`), HOST_WORKSPACE_PORT)).toBe("http://desk.tesseract.internal:7702");
    expect(baseUrlOf(computerHost(deskNode, null), HOST_SHELL_PORT)).toBe("http://100.64.0.4:7701");
    expect(baseUrlOf(computerHost({ ...deskNode, ips: [] }, null), HOST_SHELL_PORT)).toBeNull();
  });

  it("names this phone for the controller within the limit", () => {
    expect(claimClientName("  Dev's iPhone ")).toBe("Dev's iPhone");
    expect(claimClientName(null)).toBe("Tesseract mobile");
    expect(claimClientName("x".repeat(100))).toHaveLength(64);
  });
});

describe("computer rows", () => {
  const base = { accountId: "acc_1", claims: [], attempts: {}, sandboxes: [] };

  it("offers Connect for online computers and nothing for offline ones", () => {
    const rows = computerRows([sandboxComputer, offlineComputer], base);
    expect(rows.map((row) => [row.status, row.actionLabel])).toEqual([
      ["available", COMPUTERS_COPY.connect],
      ["offline", null],
    ]);
    expect(rows[0].subtitle).toBe("Sandbox · Ready to connect");
  });

  it("shows progress, errors and saved computers of this account only", () => {
    const claim = { nodeId: "11", accountId: "acc_1", service: "sandbox" as const, sandboxId: "sbx_1", deviceId: "d1", claimedAt: "" };
    const [savedRow] = computerRows([sandboxComputer], { ...base, claims: [claim], sandboxes: [saved] });
    expect(savedRow).toMatchObject({ status: "saved", sandboxId: "sbx_1", actionLabel: COMPUTERS_COPY.open });

    const [otherAccount] = computerRows([sandboxComputer], { ...base, accountId: "acc_2", claims: [claim], sandboxes: [saved] });
    expect(otherAccount.status).toBe("available");

    const [removed] = computerRows([sandboxComputer], { ...base, claims: [claim] });
    expect(removed.status).toBe("available");

    const [claiming] = computerRows([sandboxComputer], { ...base, attempts: { "11": { status: "claiming" } } });
    expect(claiming).toMatchObject({ status: "claiming", actionLabel: null });

    const [failed] = computerRows([sandboxComputer], { ...base, attempts: { "11": { status: "error", message: "nope" } } });
    expect(failed).toMatchObject({ status: "error", error: "nope", actionLabel: COMPUTERS_COPY.retry });
  });
});

describe("describeClaimError", () => {
  it("explains controller refusals and transport failures", () => {
    expect(describeClaimError(new ClaimError(404, "claim_disabled", "x"))).toBe(CLAIM_ERRORS.claimDisabled);
    expect(describeClaimError(new ClaimError(404, "http_404", "x"))).toBe(CLAIM_ERRORS.unsupported);
    expect(describeClaimError(new ClaimError(403, "wrong_account", "x"))).toBe(CLAIM_ERRORS.wrongAccount);
    expect(describeClaimError(new ClaimError(401, "assertion_replayed", "x"))).toBe(CLAIM_ERRORS.invalid);
    expect(describeClaimError(new ClaimError(429, "rate_limited", "x"))).toBe(CLAIM_ERRORS.rateLimited);
    expect(describeClaimError(new ClaimError(0, "network_error", "x"))).toBe(CLAIM_ERRORS.unreachable);
    expect(describeClaimError(new AccountApiError(429, "rate_limited", "x"))).toBe(ACCOUNT_ERRORS.rateLimited);
    expect(describeClaimError(new TailnetUnavailableError())).toBe(ACCOUNT_ERRORS.tailnetUnavailable);
  });
});

describe("one computer with its sandbox", () => {
  const peer = (id: string, hostName: string) => ({ id, hostName, dnsName: `${hostName}.tail1.ts.net.`, ips: [], os: "linux", online: true, userLoginName: "me@x", tags: [] });

  it("takes the sandbox named by a host workspace into the host's row, claimed first on its own node", () => {
    const computers = computersFromProbes([
      { peer: peer("n1", "pc-sandbox"), host: "pc-sandbox.tail1.ts.net", services: [{ service: "sandbox", name: "pc-sandbox", version: "1", sandboxId: "pc-sandbox" }] },
      {
        peer: peer("n2", "pc"),
        host: "pc.tail1.ts.net",
        services: [
          { service: "host-workspace", name: "pc", version: "1", localSandbox: "pc-sandbox" },
          { service: "host-shell", name: "pc", version: "1" },
        ],
      },
    ]);
    expect(computers).toHaveLength(1);
    expect(computers[0]).toMatchObject({ id: "n2", kind: "desktop", host: "pc.tail1.ts.net" });
    expect(computers[0]?.steps.map(({ service, host }) => [service, host])).toEqual([
      ["sandbox", "pc-sandbox.tail1.ts.net"],
      ["host-workspace", undefined],
      ["host-shell", undefined],
    ]);
  });

  it("keeps a sandbox of another computer on its own row", () => {
    const computers = computersFromProbes([
      { peer: peer("n1", "box"), host: "box.tail1.ts.net", services: [{ service: "sandbox", name: "box", version: "1", sandboxId: "box" }] },
      { peer: peer("n2", "pc"), host: "pc.tail1.ts.net", services: [{ service: "host-workspace", name: "pc", version: "1", localSandbox: "pc-sandbox" }] },
    ]);
    expect(computers.map(({ id }) => id)).toEqual(["n2", "n1"]);
  });
});
