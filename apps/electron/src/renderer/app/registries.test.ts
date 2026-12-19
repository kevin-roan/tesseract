import { describe, expect, it } from "vitest";
import { ALL_FEATURES, DEFAULT_FEATURES } from "../../shared/features";
import { ONBOARDING_STEP_ALIASES, ONBOARDING_STEP_IDS, PAGE_IDS, PREFERENCES_SECTION_IDS } from "../../shared/routes";
import { featureOnboardingSteps, ONBOARDING_STEPS } from "./registry/onboarding";
import { featurePages, PAGES } from "./registry/pages";
import { featurePreferencesSections, PREFERENCES_SECTIONS } from "./registry/preferences";

describe("registries", () => {
  it("registers every page in GTK order with the sandbox feature", () => {
    expect(featurePages(ALL_FEATURES).map((page) => page.id)).toEqual([...PAGE_IDS]);
  });

  it("shows only the host pages and the emulator by default", () => {
    expect(PAGES.map((page) => page.id)).toEqual(featurePages(DEFAULT_FEATURES).map((page) => page.id));
    expect(PAGES.map((page) => page.id)).toEqual(["overview", "agents", "chats", "verdicts", "projects", "issues", "files", "terminals", "processes", "shell", "emulator", "host-run"]);
  });

  it("registers every onboarding step in order with the sandbox feature", () => {
    expect(featureOnboardingSteps(ALL_FEATURES).map((step) => step.id)).toEqual(ONBOARDING_STEP_IDS.filter((id) => !ONBOARDING_STEP_ALIASES[id]));
  });

  it("runs welcome, sign in, Claude, phone and done by default", () => {
    expect(ONBOARDING_STEPS.map((step) => step.id)).toEqual(["welcome", "account", "claude", "pair", "finish"]);
  });

  it("registers every preferences section in order with the sandbox feature", () => {
    expect(featurePreferencesSections(ALL_FEATURES).map((section) => section.id)).toEqual([...PREFERENCES_SECTION_IDS]);
  });

  it("hides the containers and sandbox preferences by default", () => {
    expect(PREFERENCES_SECTIONS.map((section) => section.id)).toEqual(["connection", "account", "appearance", "claude", "host-shell", "stt", "android", "about"]);
  });
});
