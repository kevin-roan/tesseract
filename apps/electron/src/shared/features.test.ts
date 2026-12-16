import { describe, expect, it } from "vitest";
import {
  ALL_FEATURES,
  DEFAULT_FEATURES,
  formatFeatureList,
  onboardingStepEnabled,
  pageEnabled,
  parseFeatureList,
  preferencesSectionEnabled,
  resolveFeatures,
  serviceEnabled,
} from "./features";

describe("feature flags", () => {
  it("are all off by default", () => {
    expect(resolveFeatures()).toEqual(DEFAULT_FEATURES);
    expect(resolveFeatures({ env: "", settings: "" }).sandbox).toBe(false);
  });

  it("parse comma or space separated lists and ignore unknown names", () => {
    expect(parseFeatureList("sandbox")).toEqual(["sandbox"]);
    expect(parseFeatureList(" Sandbox , nope")).toEqual(["sandbox"]);
    expect(parseFeatureList("nope other")).toEqual([]);
    expect(parseFeatureList("all")).toEqual(["sandbox"]);
    expect(parseFeatureList(undefined)).toEqual([]);
  });

  it("turn on from the environment or the persisted setting", () => {
    expect(resolveFeatures({ env: "sandbox" }).sandbox).toBe(true);
    expect(resolveFeatures({ settings: "sandbox" }).sandbox).toBe(true);
    expect(resolveFeatures({ env: "other", settings: "" }).sandbox).toBe(false);
    expect(formatFeatureList(resolveFeatures({ env: "sandbox" }))).toBe("sandbox");
    expect(formatFeatureList(DEFAULT_FEATURES)).toBe("");
  });

  it("hide the sandbox pages, preferences, steps and services while off", () => {
    for (const page of ["containers", "domains", "display"] as const) {
      expect(pageEnabled(page, DEFAULT_FEATURES)).toBe(false);
      expect(pageEnabled(page, ALL_FEATURES)).toBe(true);
    }
    for (const page of ["overview", "agents", "projects", "issues", "files", "terminals", "processes", "shell", "emulator"] as const) {
      expect(pageEnabled(page, DEFAULT_FEATURES)).toBe(true);
    }
    expect(["containers", "sandbox"].every((id) => !preferencesSectionEnabled(id as never, DEFAULT_FEATURES))).toBe(true);
    expect(["stt", "android", "host-shell"].every((id) => preferencesSectionEnabled(id as never, DEFAULT_FEATURES))).toBe(true);
    expect(["docker", "sandbox", "build", "android"].every((id) => !onboardingStepEnabled(id as never, DEFAULT_FEATURES))).toBe(true);
    expect(onboardingStepEnabled("pair", DEFAULT_FEATURES)).toBe(true);
    expect(serviceEnabled("docker", DEFAULT_FEATURES)).toBe(false);
    expect(serviceEnabled("docker", ALL_FEATURES)).toBe(true);
    expect(serviceEnabled("hostShell", DEFAULT_FEATURES)).toBe(true);
    expect(serviceEnabled("android", DEFAULT_FEATURES)).toBe(true);
  });
});
