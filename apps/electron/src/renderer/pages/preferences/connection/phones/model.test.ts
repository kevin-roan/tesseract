import type { FetchLike, HttpResponse } from "@tesseract/client";
import { describe, expect, it } from "vitest";
import { forgetPhone, listPhones, phoneSubtitle, PhonesUnsupportedError } from "./model";

const DEVICE = { id: "d1", name: "Kev's iPhone", accountId: "acc1", service: "sandbox" as const, createdAt: "2026-11-01T10:00:00.000Z", lastUsedAt: null };

function response(status: number, body: unknown = null): HttpResponse {
  const text = body === null ? "" : JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, statusText: "", headers: { get: () => null }, text: async () => text, arrayBuffer: async () => new ArrayBuffer(0) };
}

function fetchWith(status: number, body?: unknown) {
  const calls: { url: string; method: string; auth: string | undefined }[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, method: init.method, auth: init.headers.Authorization });
    return response(status, body);
  };
  return { fetch, calls };
}

const target = { apiUrl: "http://box.tesseract.internal:7700/", token: "main" };

describe("phones", () => {
  it("lists the device tokens with the main token", async () => {
    const { fetch, calls } = fetchWith(200, { devices: [DEVICE] });
    expect(await listPhones(fetch, target, new AbortController().signal)).toEqual([DEVICE]);
    expect(calls[0]).toEqual({ url: "http://box.tesseract.internal:7700/v1/auth/devices", method: "GET", auth: "Bearer main" });
  });

  it("treats 401/403/404 as unsupported and other failures as errors", async () => {
    await expect(listPhones(fetchWith(404).fetch, target, new AbortController().signal)).rejects.toBeInstanceOf(PhonesUnsupportedError);
    await expect(listPhones(fetchWith(403).fetch, target, new AbortController().signal)).rejects.toBeInstanceOf(PhonesUnsupportedError);
    const failure = listPhones(fetchWith(500).fetch, target, new AbortController().signal);
    await expect(failure).rejects.toThrow("HTTP 500");
    await expect(failure).rejects.not.toBeInstanceOf(PhonesUnsupportedError);
  });

  it("forgets a phone by id", async () => {
    const { fetch, calls } = fetchWith(204);
    await forgetPhone(fetch, target, "d 1");
    expect(calls[0]).toMatchObject({ url: "http://box.tesseract.internal:7700/v1/auth/devices/d%201", method: "DELETE" });
    await expect(forgetPhone(fetchWith(404).fetch, target, "x")).rejects.toThrow("HTTP 404");
  });

  it("describes the service and last use", () => {
    expect(phoneSubtitle(DEVICE, () => null)).toBe("Sandbox · not used yet");
    expect(phoneSubtitle({ ...DEVICE, service: "host-workspace", lastUsedAt: "2026-11-02T10:00:00.000Z" }, () => "Nov 2")).toBe("This computer · last used Nov 2");
  });
});
