import { describe, expect, it } from "vitest";
import { FIXTURE_LOCAL_PAIR, FIXTURE_PAIR } from "../../fixtures/onboarding-final/data";
import { pairAudience, pairView } from "./model";

describe("pairView", () => {
  it("is ready with a caption when the link is known", () => {
    expect(pairView(FIXTURE_PAIR, null, false)).toEqual({
      kind: "ready",
      link: FIXTURE_PAIR.link,
      local: false,
      direct: false,
      caption: "tesseract-sandbox · https://tesseract-sandbox.tail1234.ts.net",
    });
  });

  it("falls back to the URL without a name and keeps local mode", () => {
    const view = pairView({ ...FIXTURE_LOCAL_PAIR, name: null }, null, false);
    expect(view).toMatchObject({
      kind: "ready",
      local: true,
      caption: "http://127.0.0.1:7700",
    });
  });

  it("reports errors once loading stops", () => {
    expect(pairView(null, "boom", false)).toEqual({
      kind: "error",
      message: "Can't build a pairing link: boom",
    });
    expect(pairView(null, "boom", true)).toEqual({ kind: "loading" });
    expect(pairView(null, null, false)).toEqual({ kind: "loading" });
  });
});

describe("pairAudience", () => {
  it("leads with the same-account path when signed in, Tailscale wording for a signed-out Tailscale sandbox", () => {
    expect(pairAudience({ signedIn: true, mode: "tailscale", sandbox: true })).toBe("account");
    expect(pairAudience({ signedIn: false, mode: "host-tailscale", sandbox: true })).toBe("tailscale");
    expect(pairAudience({ signedIn: true, mode: "tesseract-net", sandbox: true })).toBe("account");
    expect(pairAudience({ signedIn: true, mode: "tailscale", sandbox: false })).toBe("account");
    expect(pairAudience({ signedIn: false, mode: null, sandbox: false })).toBe("signed-out");
  });
});
