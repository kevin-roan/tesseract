import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parsePairingLink } from "@tesseract/protocol";
import { afterEach, describe, expect, it } from "vitest";
import { stackEndpoint } from "./health";
import { isLoopbackUrl, pairingInfo, readPairing } from "./pairing";
import { generateToken, sandboxImageRef, sandboxStackFromConfig, withSandboxStack } from "./settings";
import { FakeDocker, tempStack, type TempStack } from "./test-support";

let stack: TempStack;
afterEach(() => stack?.cleanup());

describe("stackEndpoint", () => {
  it("derives health candidates per mode", () => {
    expect(stackEndpoint({ TESSERACT_MODE: "local", TESSERACT_CONTROLLER_HOST_PORT: "7811" }, {}).candidates).toEqual(["http://127.0.0.1:7811"]);
    expect(stackEndpoint({ TESSERACT_MODE: "host-tailscale", TESSERACT_BIND_ADDR: "100.1.2.3" }, {}).candidates).toEqual(["http://100.1.2.3:7700"]);
    const tailnet = stackEndpoint({ TESSERACT_MODE: "tailscale", TESSERACT_HOSTNAME: "box", TS_TAILNET_DOMAIN: "t.ts.net" }, { TESSERACT_TOKEN: "x" });
    expect(tailnet).toMatchObject({ candidates: ["https://box.t.ts.net"], pairingUrl: "https://box.t.ts.net", container: "tesseract-sandbox-1" });
    expect(tailnet.env.TESSERACT_TOKEN).toBeUndefined();
  });

  it("checks the loopback port first for a tailscale sandbox that publishes it, also before its first login", () => {
    const fresh = stackEndpoint({ TESSERACT_MODE: "tailscale", TESSERACT_TAILSCALE_PUBLISH: "1", TS_TAILNET_DOMAIN: "" }, {});
    expect(fresh).toMatchObject({ candidates: ["http://127.0.0.1:7700"], pairingUrl: null });
    const joined = stackEndpoint({ TESSERACT_MODE: "tailscale", TESSERACT_TAILSCALE_PUBLISH: "1", TESSERACT_HOSTNAME: "box", TS_TAILNET_DOMAIN: "t.ts.net" }, {});
    expect(joined.candidates).toEqual(["http://127.0.0.1:7700", "https://box.t.ts.net"]);
  });
});

describe("pairing", () => {
  it("builds a tesseract://pair link and flags loopback URLs", () => {
    const info = pairingInfo({ apiUrl: "http://127.0.0.1:7700", token: "tok", name: "box", pairingUrl: null });
    expect(info.local).toBe(true);
    expect(parsePairingLink(info.link)).toEqual({ ok: true, value: { url: "http://127.0.0.1:7700", token: "tok", name: "box" } });
    expect(pairingInfo({ apiUrl: "http://127.0.0.1:7700", token: "tok", name: null, pairingUrl: "https://box.t.ts.net" })).toMatchObject({
      url: "https://box.t.ts.net",
      local: false,
    });
    expect(isLoopbackUrl("http://localhost:1")).toBe(true);
  });

  it("falls back to the env-file token when discovery fails", async () => {
    stack = tempStack();
    const context = stack.context(new FakeDocker().deps());
    mkdirSync(dirname(context.envFile), { recursive: true });
    writeFileSync(context.envFile, "TESSERACT_MODE=local\nTESSERACT_TOKEN=abc123\nTESSERACT_HOSTNAME=box\n");
    const info = await readPairing(context);
    expect(info).toMatchObject({ url: "http://127.0.0.1:7700", name: "box", local: true });
  });

  it("reports the discovery error when nothing is reachable", async () => {
    stack = tempStack();
    const context = stack.context(
      new FakeDocker().deps({ discover: async () => ({ ok: false, error: "docker is not installed on this machine" }) }),
    );
    await expect(readPairing(context)).rejects.toMatchObject({ code: "unavailable", message: "docker is not installed on this machine" });
  });
});

describe("settings", () => {
  it("reads and writes sandboxStack while preserving other keys", () => {
    const stackConfig = { envFile: "/e", project: "tesseract", mode: "local" as const, image: "i", builtAt: null, components: ["mono" as const] };
    const data = withSandboxStack({ zoom: 1 }, stackConfig);
    expect(data).toEqual({ zoom: 1, sandboxStack: stackConfig });
    expect(sandboxStackFromConfig(data)).toEqual(stackConfig);
    expect(sandboxStackFromConfig({ sandboxStack: { project: "x" } })).toBeNull();
    expect(withSandboxStack(data, null)).toEqual({ zoom: 1 });
  });

  it("resolves the pull ref from config, then the environment", () => {
    expect(sandboxImageRef({ sandboxImageRef: "a/b:1" }, { TESSERACT_SANDBOX_IMAGE_REF: "c/d:2" })).toBe("a/b:1");
    expect(sandboxImageRef({}, { TESSERACT_SANDBOX_IMAGE_REF: "c/d:2" })).toBe("c/d:2");
    expect(sandboxImageRef({}, {})).toBeNull();
  });

  it("generates URL-safe pairing tokens", () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateToken()).not.toBe(token);
  });
});
