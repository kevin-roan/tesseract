import type { ProviderState } from "@tesseract/protocol";

export const PROVIDER_STATUS_LABELS = {
  states: {
    checking: "Checking…",
    ready: "Ready",
    not_installed: "Not installed",
    signed_out: "Signed out",
    disabled: "Off",
    error: "Needs attention",
  } satisfies Record<ProviderState, string>,
  readyWith: (auth: string) => `Ready · ${auth}`,
} as const;

export const PROVIDER_ERRORS = { notConnected: "Not connected" } as const;
