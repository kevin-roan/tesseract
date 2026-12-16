import type { FetchLike } from "@tesseract/client";
import { describe, expect, it } from "vitest";
import { claimMasterHost, hostShellUrlOf } from "./claim";

function fetchReturning(status: number, body: unknown, seen: { url?: string; body?: string } = {}): FetchLike {
  return (async (url: string, init: { body?: string }) => {
    seen.url = url;
    seen.body = init.body;
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as unknown as FetchLike;
}

describe("hostShellUrlOf", () => {
  it("points at the host shell port on the machine's host", () => {
    expect(hostShellUrlOf("http://arch-host.tail1.ts.net:7702")).toBe("http://arch-host.tail1.ts.net:7701");
    expect(hostShellUrlOf("https://100.95.110.78")).toBe("http://100.95.110.78:7701");
  });

  it("skips loopback and invalid URLs", () => {
    expect(hostShellUrlOf("http://127.0.0.1:7702")).toBeNull();
    expect(hostShellUrlOf("not a url")).toBeNull();
  });
});

describe("claimMasterHost", () => {
  it("claims by tailnet identity and returns the saved host", async () => {
    const seen: { url?: string; body?: string } = {};
    const host = await claimMasterHost("http://arch-host.tail1.ts.net:7702", fetchReturning(200, { token: "tok", deviceId: "dev", name: "arch " }, seen));
    expect(seen.url).toBe("http://arch-host.tail1.ts.net:7701/v1/auth/claim");
    expect(JSON.parse(seen.body ?? "")).toEqual({ mode: "tailnet" });
    expect(host).toEqual({ url: "http://arch-host.tail1.ts.net:7701", name: "arch", token: "tok" });
  });

  it("returns null when the host shell refuses or answers garbage", async () => {
    expect(await claimMasterHost("http://arch:7702", fetchReturning(403, { error: { code: "wrong_account", message: "no" } }))).toBeNull();
    expect(await claimMasterHost("http://arch:7702", fetchReturning(200, "nope"))).toBeNull();
    expect(await claimMasterHost("http://127.0.0.1:7702", fetchReturning(200, { token: "t", deviceId: "d", name: "" }))).toBeNull();
  });
});
