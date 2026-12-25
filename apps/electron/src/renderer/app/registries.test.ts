import { describe, expect, it } from "vitest";
import { ALL_FEATURES, DEFAULT_FEATURES } from "../../shared/features";
import { ONBOARDING_STEP_ALIASES, ONBOARDING_STEP_IDS, PAGE_IDS, PREFERENCES_SECTION_IDS } from "../../shared/routes";
import { featureOnboardingSteps, ONBOARDING_STEPS } from "./registry/onboarding";
import { featurePages, PAGES, pagesFor } from "./registry/pages";
import { featurePreferencesSections, PREFERENCES_SECTIONS, preferencesSectionsFor } from "./registry/preferences";

describe("registries", () => {
  it("registers every page in GTK order with the sandbox feature", () => {
    expect(featurePages(ALL_FEATURES).map((page) => page.id)).toEqual([...PAGE_IDS]);
  });

  it("shows only the host pages and the emulator by default", () => {
    expect(PAGES.map((page) => page.id)).toEqual(featurePages(DEFAULT_FEATURES).map((page) => page.id));
    expect(PAGES.map((page) => page.id)).toEqual(["overview", "inbox", "agents", "chats", "verdicts", "brain", "projects", "issues", "files", "terminals", "processes", "shell", "emulator", "host-run"]);
  });

  it("adds containers, domains, display and their settings while a sandbox is active", () => {
    const pages = pagesFor(false, true).map((page) => page.id);
    expect(pages).toEqual(expect.arrayContaining(["containers", "domains", "display"]));
    expect(pagesFor(true, false)).toEqual(PAGES);
    expect(preferencesSectionsFor(true).map((section) => section.id)).toEqual(expect.arrayContaining(["containers", "sandbox"]));
    expect(preferencesSectionsFor(false)).toBe(PREFERENCES_SECTIONS);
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
    expect(PREFERENCES_SECTIONS.map((section) => section.id)).toEqual(["appearance", "keybindings", "providers", "claude", "stt", "read-aloud", "about", "connection", "account", "host-shell", "remote-desktop", "android", "dynamic-island"]);
  });
});
