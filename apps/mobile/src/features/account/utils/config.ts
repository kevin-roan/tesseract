import { isPlaceholderAccountUrl, resolveAccountUrl } from "@tesseract/protocol";

/** EXPO_PUBLIC_ACCOUNT_URL, else the built-in DEFAULT_ACCOUNT_URL. */
export function accountServiceUrl(): string {
  return resolveAccountUrl(process.env.EXPO_PUBLIC_ACCOUNT_URL);
}

export function isAccountServiceConfigured(url: string | null = accountServiceUrl()): url is string {
  return Boolean(url) && !isPlaceholderAccountUrl(url as string);
}
