import { ApiError, NetworkError, ProtocolError, ProtocolVersionError } from "@tesseract/client";

import { describeHostError, hostIssueFor } from "@/features/host-shell/utils/errors";
import { hostName, parseHostPairingText } from "@/features/host-shell/utils/pairing";

describe("host pairing links", () => {
  it("parses tesseract://host links", () => {
    const parsed = parseHostPairingText("tesseract://host?url=http%3A%2F%2F100.64.0.1%3A7701&token=abc&name=desk");
    expect(parsed).toEqual({ ok: true, draft: { url: "http://100.64.0.1:7701", token: "abc", name: "desk" } });
  });

  it("refuses sandbox pairing links and other schemes", () => {
    const sandbox = parseHostPairingText("tesseract://pair?url=http%3A%2F%2F127.0.0.1%3A7700&token=abc");
    expect(sandbox.ok).toBe(false);
    if (!sandbox.ok) expect(sandbox.message).toContain("tesseract://host");
    expect(parseHostPairingText("https://example.com").ok).toBe(false);
  });

  it("falls back to the host id, then a default name", () => {
    expect(hostName(" desk ", "box")).toBe("desk");
    expect(hostName("", "box")).toBe("box");
    expect(hostName("", "")).toBe("Host");
  });
});

describe("host errors", () => {
  it("separates a refused token from a host that still wants a PIN", () => {
    const unauthorized = new ApiError(401, "unauthorized", "Missing or invalid host token");
    const outdated = new ApiError(401, "unauthorized", "Missing or expired host session; unlock with the PIN");
    const forbidden = new ApiError(403, "forbidden", "Only the host token can do that");
    expect(hostIssueFor(unauthorized)).toBe("unauthorized");
    expect(describeHostError(unauthorized)).toContain("Pair again");
    expect(hostIssueFor(outdated)).toBe("outdated");
    expect(describeHostError(outdated)).toContain("out of date");
    expect(hostIssueFor(forbidden)).toBeNull();
    expect(describeHostError(forbidden)).toBe("Only the host token can do that");
  });

  it("explains transport and protocol problems", () => {
    expect(describeHostError(new NetworkError("down"))).toContain("Tailscale");
    expect(describeHostError(new ProtocolError("/v1/health", "bad"))).toContain("not a host shell");
    const version = new ProtocolVersionError("/v1/health", 2, 1);
    expect(describeHostError(version)).toContain("protocol v2");
    expect(hostIssueFor(version)).toBe("incompatible");
  });
});
