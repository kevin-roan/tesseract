import type { DeviceWindowKind } from "./device-window";

export const PAGE_IDS = ["overview", "inbox", "agents", "chats", "verdicts", "brain", "projects", "issues", "files", "terminals", "display", "processes", "containers", "domains", "shell", "emulator", "host-run"] as const;
export type PageId = (typeof PAGE_IDS)[number];
export const DEFAULT_PAGE: PageId = "overview";

export const PAGE_SECTIONS = ["sandbox", "host", "app"] as const;
export type PageSection = (typeof PAGE_SECTIONS)[number];

export const PREFERENCES_SECTION_IDS = ["appearance", "keybindings", "providers", "claude", "stt", "read-aloud", "about", "connection", "account", "host-shell", "remote-desktop", "android", "dynamic-island", "containers", "sandbox"] as const;
export type PreferencesSectionId = (typeof PREFERENCES_SECTION_IDS)[number];

export const ONBOARDING_STEP_IDS = ["welcome", "account", "docker", "claude", "sandbox", "build", "android", "pair", "finish"] as const;
export type OnboardingStepId = (typeof ONBOARDING_STEP_IDS)[number];
export const ONBOARDING_STEP_ALIASES: Partial<Record<OnboardingStepId, OnboardingStepId>> = { build: "sandbox" };
/** Only part of the wizard when the user adds a sandbox (ADR 0015). */
export const SANDBOX_ONBOARDING_STEPS: readonly OnboardingStepId[] = ["docker", "sandbox", "build"];
export const OPTIONAL_ONBOARDING_STEPS: readonly OnboardingStepId[] = ["account", "android", "pair"];

export const ROUTE = {
  page: (id: PageId, sub = "") => `/${id}${sub ? `/${sub.replace(/^\/+/, "")}` : ""}`,
  onboarding: (step: OnboardingStepId) => `/onboarding/${step}`,
  device: (kind: DeviceWindowKind) => `/device/${kind}`,
  float: (runId?: string) => (runId ? `/float/${encodeURIComponent(runId)}` : "/float"),
  preview: (runId?: string) => (runId ? `/preview/${encodeURIComponent(runId)}` : "/preview"),
  chat: (runId: string) => `/chat/${encodeURIComponent(runId)}`,
  gallery: (entry?: string) => (entry ? `/gallery/${entry}` : "/gallery"),
  desktopCapture: () => "/remote-desktop/capture",
  desktopApproval: () => "/remote-desktop/approval",
} as const;

export const SEARCH_PARAM = {
  preferences: "preferences",
  dialog: "dialog",
  fixtures: "fixtures",
  scheme: "scheme",
  features: "features",
} as const;

export function isPageId(value: string): value is PageId {
  return (PAGE_IDS as readonly string[]).includes(value);
}

export function isOnboardingStepId(value: string): value is OnboardingStepId {
  return (ONBOARDING_STEP_IDS as readonly string[]).includes(value);
}

export function isPreferencesSectionId(value: string): value is PreferencesSectionId {
  return (PREFERENCES_SECTION_IDS as readonly string[]).includes(value);
}
