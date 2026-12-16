import { describe, expect, it } from "vitest";
import { TAILNET_RUNNING } from "../../fixtures/account/data";
import { networkRow } from "./model";

describe("account step network row", () => {
  it("reports the host's Tesseract Network node", () => {
    expect(networkRow(null)).toBeNull();
    expect(networkRow(TAILNET_RUNNING)).toEqual({ status: "ok", subtitle: "This computer is on your network as devbox-host" });
    expect(networkRow({ ...TAILNET_RUNNING, status: "starting" })?.status).toBe("running");
    expect(networkRow({ ...TAILNET_RUNNING, status: "error", error: "boom" })).toEqual({ status: "error", subtitle: "Couldn't join: boom" });
    expect(networkRow({ ...TAILNET_RUNNING, status: "missing", error: null })?.status).toBe("warning");
    expect(networkRow({ ...TAILNET_RUNNING, status: "off", mode: "auto", tailscaleDetected: true })?.subtitle).toMatch(/Tailscale is running/);
  });
});
