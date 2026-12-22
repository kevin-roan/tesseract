import { describe, expect, it, vi } from "vitest";
import { loadAvatar } from "./avatar";
import { HOST_TAILNET_AVATAR } from "./constants";

const URL_OK = "https://pics.example/me.png";
const respond = (body: BodyInit, type: string, status = 200) => async () => new Response(body, { status, headers: { "content-type": type } });

describe("loadAvatar", () => {
  it("returns the photo as a data URL", async () => {
    expect(await loadAvatar(URL_OK, respond("png", "image/png; charset=binary"))).toBe("data:image/png;base64,cG5n");
  });

  it("does not request missing or non-https URLs", async () => {
    const fetchImage = vi.fn(respond("png", "image/png"));
    for (const url of [undefined, "", "nope", "http://pics.example/me.png", "file:///etc/passwd"]) expect(await loadAvatar(url, fetchImage)).toBeNull();
    expect(fetchImage).not.toHaveBeenCalled();
  });

  it("ignores failures, other content and oversized images", async () => {
    expect(await loadAvatar(URL_OK, respond("no", "image/png", 404))).toBeNull();
    expect(await loadAvatar(URL_OK, respond("<html>", "text/html"))).toBeNull();
    expect(await loadAvatar(URL_OK, respond("x".repeat(HOST_TAILNET_AVATAR.maxBytes + 1), "image/png"))).toBeNull();
    expect(await loadAvatar(URL_OK, () => Promise.reject(new Error("offline")))).toBeNull();
  });
});
