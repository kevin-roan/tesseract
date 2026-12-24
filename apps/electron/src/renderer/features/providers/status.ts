import type { Provider, ProviderState } from "@tesseract/protocol";
import type { Tone } from "../../theme/colors";
import { PROVIDER_STATUS_LABELS as L } from "./labels";

const STATE_TONES: Readonly<Record<ProviderState, Tone>> = {
  checking: "info",
  ready: "success",
  not_installed: "warning",
  signed_out: "warning",
  disabled: "neutral",
  error: "danger",
};

export interface ProviderStatus {
  headline: string;
  tone: Tone;
}

export function providerStatus(provider: Provider): ProviderStatus {
  const state = provider.enabled ? provider.state : "disabled";
  const { auth } = provider;
  const headline = state === "ready" && auth.state === "signed_in" && auth.label ? L.readyWith(auth.label) : L.states[state];
  return { headline, tone: STATE_TONES[state] };
}
