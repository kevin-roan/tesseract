import { DEFAULT_ACCOUNT_URL, PLACEHOLDER_ACCOUNT_HOST_SUFFIX } from "./constants";

/** True when `url` points at a placeholder host (`*.invalid`), i.e. this build has no account service configured. */
export function isPlaceholderAccountUrl(url: string): boolean {
  let host: string;
  try {
    host = new URL(url.trim()).hostname.toLowerCase();
  } catch {
    return false;
  }
  const bare = host.endsWith(".") ? host.slice(0, -1) : host;
  return bare === PLACEHOLDER_ACCOUNT_HOST_SUFFIX.slice(1) || bare.endsWith(PLACEHOLDER_ACCOUNT_HOST_SUFFIX);
}

/**
 * Account service URL in resolution order: user override, then build/env value, then `DEFAULT_ACCOUNT_URL`.
 * Blank candidates are skipped; trailing slashes are dropped.
 */
export function resolveAccountUrl(...candidates: Array<string | null | undefined>): string {
  for (const candidate of candidates) {
    const value = candidate?.trim().replace(/\/+$/, "");
    if (value) return value;
  }
  return DEFAULT_ACCOUNT_URL;
}
