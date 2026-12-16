import { describe, expect, it } from "vitest";
import type { HostInfo, OnboardingState } from "../../shared/contracts/onboarding";
import type { SetupChoices } from "../../shared/contracts/sandbox";
import { initialOnboardingState } from "./index";
import { ALL_FEATURES, DEFAULT_FEATURES } from "../../shared/features";
import { canonicalStep, nextStep, onboardingSteps, resolveStatuses, resumableStep } from "./statuses";

const HOST: HostInfo = {
  platform: "linux",
  arch: "x64",
  osVersion: "6.0",
  cpus: 8,
  memBytes: 16e9,
  translated: false,
  homeDir: "/home/dev",
  freeDiskBytes: 100e9,
};

function state(patch: Partial<OnboardingState> = {}): OnboardingState {
  return { ...initialOnboardingState(HOST, {} as SetupChoices), ...patch };
}

describe("onboarding statuses", () => {
  it("marks the current step active and the rest pending", () => {
    const statuses = resolveStatuses(state(), new Set(), "linux");
    expect(statuses.welcome).toBe("active");
    expect(statuses.docker).toBe("pending");
  });

  it("derives done, running and skipped", () => {
    const statuses = resolveStatuses(
      state({ step: "android", build: { kind: "done", apiUrl: "http://127.0.0.1:7700", imageId: "sha256:1" }, android: { kind: "installing", pkg: "emulator", index: 0, count: 1, stage: "downloading", received: 0, total: 1, bytesPerSecond: null } }),
      new Set(["pair"]),
      "linux",
    );
    expect(statuses.welcome).toBe("done");
    expect(statuses.sandbox).toBe("done");
    expect(statuses.build).toBe("done");
    expect(statuses.android).toBe("running");
    expect(statuses.pair).toBe("skipped");
  });

  it("marks the account step done once the desktop is signed in", () => {
    expect(resolveStatuses(state({ step: "claude" }), new Set(["account"]), "linux").account).toBe("skipped");
    expect(resolveStatuses(state({ step: "claude", accountSignedIn: true }), new Set(["account"]), "linux").account).toBe("done");
  });

  it("runs welcome, account, claude, pair and finish without the sandbox feature", () => {
    expect(onboardingSteps(DEFAULT_FEATURES)).toEqual(["welcome", "account", "claude", "pair", "finish"]);
    expect(nextStep("welcome")).toBe("account");
    expect(nextStep("account")).toBe("claude");
    expect(nextStep("claude")).toBe("pair");
    expect(nextStep("pair")).toBe("finish");
    expect(nextStep("finish")).toBe("finish");
  });

  it("resumes a hidden sandbox step at the start", () => {
    expect(resumableStep("docker")).toBe("welcome");
    expect(resumableStep("build")).toBe("welcome");
    expect(resumableStep("claude")).toBe("claude");
    expect(resumableStep("build", ALL_FEATURES)).toBe("sandbox");
  });

  it("folds the build step into the sandbox step with the sandbox feature", () => {
    expect(onboardingSteps(ALL_FEATURES)).toHaveLength(9);
    expect(canonicalStep("build")).toBe("sandbox");
    expect(nextStep("welcome", ALL_FEATURES)).toBe("account");
    expect(nextStep("account", ALL_FEATURES)).toBe("claude");
    expect(nextStep("claude", ALL_FEATURES)).toBe("android");
    expect(nextStep("sandbox", ALL_FEATURES)).toBe("android");
    expect(nextStep("pair", ALL_FEATURES)).toBe("finish");
    expect(nextStep("finish", ALL_FEATURES)).toBe("finish");
  });
});
