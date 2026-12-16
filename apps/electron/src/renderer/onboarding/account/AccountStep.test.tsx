import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SIGNED_OUT, TAILNET_NEEDS_LOGIN, TAILNET_RUNNING } from "../../fixtures/account/data";
import { accountFixtures, resetAccountFixture } from "../../fixtures/account/ipc";
import { overrideIpcFixtures } from "../../fixtures/registry";
import { renderStep } from "../done/test-harness";
import AccountStep from "./AccountStep";

const PLACEHOLDER = { ...SIGNED_OUT, serverUrl: "https://account.tesseract.invalid", serverSource: "default" as const, placeholder: true };
const restores: (() => void)[] = [];

beforeEach(() => {
  resetAccountFixture();
  restores.push(overrideIpcFixtures(accountFixtures));
});

afterEach(() => {
  restores.splice(0).forEach((restore) => restore());
});

describe("AccountStep", () => {
  it("signs in with Tailscale when no account server is configured, without the email form", async () => {
    const signIn = vi.fn(() => TAILNET_RUNNING);
    restores.push(overrideIpcFixtures({ account: { state: () => PLACEHOLDER }, tailnet: { state: () => TAILNET_NEEDS_LOGIN, signIn } }));
    renderStep(<AccountStep />, "/onboarding/account");
    fireEvent.click(await screen.findByRole("button", { name: "Sign in with Tailscale" }));
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(await screen.findByText("Signed in as dev@example.com. This computer is devbox-host.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
  });

  it("offers Skip until this computer is signed in", async () => {
    restores.push(overrideIpcFixtures({ account: { state: () => PLACEHOLDER }, tailnet: { state: () => TAILNET_NEEDS_LOGIN } }));
    renderStep(<AccountStep />, "/onboarding/account");
    expect(await screen.findByRole("button", { name: "Skip" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
  });

  it("keeps the email sign-in for an explicitly configured account server", async () => {
    restores.push(overrideIpcFixtures({ account: { state: () => SIGNED_OUT } }));
    renderStep(<AccountStep />, "/onboarding/account");
    expect(await screen.findByLabelText("Email")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign in with Tailscale" })).toBeNull();
  });
});
