import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emitFixtureEvent, overrideIpcFixtures } from "../../fixtures/registry";
import { FIXTURE_APPROVAL, FIXTURE_VIEWER, REMOTE_DESKTOP_STATE } from "../../fixtures/remote-desktop/data";
import { renderWithProviders } from "../../test/render";
import ApprovalWindow from "./ApprovalWindow";
import { SharingBanner } from "./SharingBanner";

const restores: (() => void)[] = [];
afterEach(() => restores.splice(0).forEach((restore) => restore()));

describe("SharingBanner", () => {
  it("lists viewers and revokes or stops at once", async () => {
    const revokeControl = vi.fn();
    const stopSharing = vi.fn();
    const viewers = [FIXTURE_VIEWER, { ...FIXTURE_VIEWER, viewerId: "dv_2", deviceName: "iPad", control: false }];
    restores.push(overrideIpcFixtures({ remoteDesktop: { state: () => ({ ...REMOTE_DESKTOP_STATE, viewers }), revokeControl, stopSharing } }));
    renderWithProviders(<SharingBanner />);
    expect((await screen.findByRole("alert")).textContent).toContain("Pixel 9 is controlling “Screen 1”");
    expect(screen.getByText("iPad is viewing “Screen 1”")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Revoke control from Pixel 9" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop sharing" }));
    expect(revokeControl).toHaveBeenCalledExactlyOnceWith("dv_1");
    expect(stopSharing).toHaveBeenCalledOnce();
    emitFixtureEvent("remoteDesktop", "state", REMOTE_DESKTOP_STATE);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});

describe("ApprovalWindow", () => {
  function render(approval = { ...FIXTURE_APPROVAL, expiresAt: Date.now() + 60_000 }) {
    const answer = vi.fn();
    const approvalResized = vi.fn();
    restores.push(overrideIpcFixtures({ remoteDesktop: { state: () => ({ ...REMOTE_DESKTOP_STATE, approvals: [approval] }), answer, approvalResized } }));
    renderWithProviders(<ApprovalWindow />);
    return { answer, approvalResized };
  }

  it("offers view, control and deny, with nothing focused", async () => {
    const { answer, approvalResized } = render();
    expect(await screen.findByText("Pixel 9 wants to view and control this computer")).toBeTruthy();
    expect(screen.getByText("100.64.0.7")).toBeTruthy();
    expect(approvalResized).toHaveBeenCalled();
    expect(document.activeElement?.tagName).not.toBe("BUTTON");
    for (const name of ["Allow control", "Allow view", "Deny"]) fireEvent.click(screen.getByRole("button", { name }));
    expect(answer.mock.calls.map(([, value]) => value)).toEqual(["control", "view", "deny"]);
  });

  it("offers no control when only viewing was asked", async () => {
    render({ ...FIXTURE_APPROVAL, control: false });
    await screen.findByText("Pixel 9 wants to view this computer");
    expect(screen.queryByRole("button", { name: "Allow control" })).toBeNull();
  });
});
