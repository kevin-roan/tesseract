import { DEFAULT_ACCOUNT_URL, isPlaceholderAccountUrl } from "@tesseract/protocol";
import type { AccountServerSource } from "../../shared/contracts/account";
import { normalizeServerUrl } from "./client";

export interface AccountUrlCandidates {
  /** Saved in Preferences (Advanced / custom server). */
  saved: string | null;
  /** `TESSERACT_ACCOUNT_URL` at runtime. */
  env?: string | null;
  /** `TESSERACT_ACCOUNT_URL` stamped at build time. */
  build?: string | null;
}

export interface ResolvedAccountServer {
  url: string;
  source: AccountServerSource;
  placeholder: boolean;
}

/** ADR 0016 §1: saved → runtime env → build-stamped → `DEFAULT_ACCOUNT_URL`; blank or non-http(s) values are skipped. */
export function resolveAccountServer(candidates: AccountUrlCandidates): ResolvedAccountServer {
  const ordered: Array<[AccountServerSource, string | null | undefined]> = [
    ["saved", candidates.saved],
    ["env", candidates.env],
    ["build", candidates.build],
  ];
  for (const [source, raw] of ordered) {
    const url = raw ? normalizeServerUrl(raw) : null;
    if (url) return { url, source, placeholder: isPlaceholderAccountUrl(url) };
  }
  return { url: DEFAULT_ACCOUNT_URL, source: "default", placeholder: isPlaceholderAccountUrl(DEFAULT_ACCOUNT_URL) };
}
