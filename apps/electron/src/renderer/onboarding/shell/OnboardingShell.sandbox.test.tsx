// @vitest-environment-options {"url":"http://localhost/?features=sandbox"}
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderRoutes } from "../../test/render";
import { OnboardingShell } from "./OnboardingShell";
import { useStatusOverrides } from "./status-store";
import { useSandboxTrackStore } from "./wizard-steps";
import { skipMotionDuringTests } from "./test-motion";

const routes = [{ path: "/onboarding/:step?", element: <OnboardingShell /> }];

skipMotionDuringTests();

afterEach(() => {
  useStatusOverrides.getState().reset();
  useSandboxTrackStore.getState().reset();
});

describe("OnboardingShell with the sandbox feature", () => {
  it("lists the Android step in the direct track", async () => {
    renderRoutes(routes, "/onboarding/welcome");
    expect(await screen.findByText("Step 1 of 6")).toBeTruthy();
    expect(screen.getAllByText("Optional")).toHaveLength(3);
  });

  it("adds the Docker and sandbox steps when a sandbox is chosen", async () => {
    renderRoutes(routes, "/onboarding/welcome");
    fireEvent.click(await screen.findByRole("button", { name: "Set up" }));
    expect(await screen.findByText("Step 2 of 8")).toBeTruthy();
    const rail = screen.getByRole("navigation", { name: "Setup steps" });
    expect(within(rail).getByRole("button", { name: /Sign in/ }).getAttribute("aria-current")).toBe("step");
    expect(screen.getByRole("button", { name: /Sandbox/ })).toBeTruthy();
  });

});
