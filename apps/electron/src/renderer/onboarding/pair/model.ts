import type { PairingInfo, ReachabilityMode } from "../../../shared/contracts/sandbox";
import { fill } from "../../components/PairDialog";
import { PAIR_STEP_LABELS } from "./labels";

export type PairStepView =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; link: string; local: boolean; direct: boolean; caption: string };

export type PairAudience = keyof typeof PAIR_STEP_LABELS.description;

const TAILSCALE_MODES: readonly ReachabilityMode[] = ["tailscale", "host-tailscale"];

/** Signed in (with Tailscale or an account), the same-account path leads (ADR 0017); else the system Tailscale wording. */
export function pairAudience(input: { signedIn: boolean; mode: ReachabilityMode | null; sandbox: boolean }): PairAudience {
  if (input.signedIn) return "account";
  if (input.sandbox && input.mode && TAILSCALE_MODES.includes(input.mode)) return "tailscale";
  return "signed-out";
}

export function pairCaption(pair: PairingInfo): string {
  return pair.name ? fill(pair.direct ? PAIR_STEP_LABELS.directCaption : PAIR_STEP_LABELS.caption, { name: pair.name, url: pair.url }) : pair.url;
}

export function pairView(pair: PairingInfo | null, error: string | null, loading: boolean): PairStepView {
  if (pair && pair.link)
    return {
      kind: "ready",
      link: pair.link,
      local: pair.local,
      direct: pair.direct === true,
      caption: pairCaption(pair),
    };
  if (error && !loading)
    return {
      kind: "error",
      message: fill(PAIR_STEP_LABELS.invalid, { error }),
    };
  return { kind: "loading" };
}
