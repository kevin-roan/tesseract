import { describe, expect, test } from "bun:test";
import {
  buildPairingLink,
  HOST_PAIRING_ACTION,
  HostHealthSchema,
  parsePairingLink,
  PROTOCOL_VERSION,
} from "../src/index";

const TOKEN = "q3Jx0mZ8yWv1_bT7-kLp2sR4nC6dE9fG0hI1jK2lM3n";

describe("host shell schemas", () => {
  test("health names the service and host", () => {
    const health = { ok: true as const, service: "host-shell" as const, version: "0.1.0", protocolVersion: PROTOCOL_VERSION, hostId: "workstation" };
    expect(HostHealthSchema.parse(health)).toEqual(health);
    expect(HostHealthSchema.safeParse({ ...health, service: "controller" }).success).toBe(false);
    expect(HostHealthSchema.safeParse({ ok: true, version: "1", protocolVersion: PROTOCOL_VERSION, sandboxId: "x" }).success).toBe(false);
  });
});

describe("host pairing links", () => {
  test("round-trip through tesseract://host", () => {
    const link = buildPairingLink({ url: "http://100.101.102.103:7701", token: TOKEN, name: "workstation" }, HOST_PAIRING_ACTION);
    expect(link.startsWith("tesseract://host?")).toBe(true);
    expect(parsePairingLink(link, HOST_PAIRING_ACTION)).toEqual({
      ok: true,
      value: { url: "http://100.101.102.103:7701", token: TOKEN, name: "workstation" },
    });
  });

  test("a sandbox link is not a host link and vice versa", () => {
    const host = buildPairingLink({ url: "http://100.101.102.103:7701", token: TOKEN }, HOST_PAIRING_ACTION);
    const sandbox = buildPairingLink({ url: "http://127.0.0.1:7700", token: TOKEN });
    expect(parsePairingLink(host)).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    expect(parsePairingLink(sandbox, HOST_PAIRING_ACTION)).toMatchObject({ ok: false, error: { code: "invalid_action", message: "Pairing link must be tesseract://host?…" } });
  });
});
