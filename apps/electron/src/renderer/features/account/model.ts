import { isPlaceholderAccountUrl, type Account } from "@tesseract/protocol";
import type { AccountState } from "../../../shared/contracts/account";
import type { HostTailnetState } from "../../../shared/contracts/tailnet";
import { TAILSCALE_SIGN_IN_LABELS as T } from "./labels";

export function accountName(account: Pick<Account, "email" | "displayName" | "id">): string {
  return account.displayName || account.email || account.id;
}

export interface SignInDraft {
  email: string;
  password: string;
}

/** The custom server saved in Preferences, else empty (the built-in one is used). */
export function savedServer(state: Pick<AccountState, "serverUrl" | "serverSource"> | null): string {
  return state?.serverSource === "saved" ? state.serverUrl : "";
}

/**
 * Whether sign-in can reach a real account service: a typed custom server must not be a placeholder; without one the
 * resolved URL decides (clearing a saved server falls back to a URL only the main process knows, so it is allowed).
 */
export function serverConfigured(state: Pick<AccountState, "serverSource" | "placeholder"> | null, draft: string | null): boolean {
  const typed = draft?.trim();
  if (typed) return !isPlaceholderAccountUrl(typed);
  if (draft !== null && state?.serverSource === "saved") return true;
  return Boolean(state && !state.placeholder);
}

export function canSubmitSignIn(draft: SignInDraft, configured: boolean): boolean {
  return Boolean(configured && draft.email.trim() && draft.password);
}

/**
 * ADR 0017: the email/password Tesseract account (Headscale) is an optional self-hosted mode, shown only when a real
 * account server is configured (saved, env or build-stamped; not the placeholder).
 */
export function accountConfigured(state: Pick<AccountState, "placeholder" | "account"> | null): boolean {
  return Boolean(state && (!state.placeholder || state.account));
}

/** Who phones sign in as to pair by themselves: the Tesseract account, else the Tailscale login of the host node. */
export function signedInAs(account: Pick<AccountState, "account"> | null, tailnet: Pick<HostTailnetState, "status" | "user"> | null): string | null {
  if (account?.account) return accountName(account.account);
  if (tailnet?.status !== "running" || !tailnet.user) return null;
  return tailnet.user.loginName || tailnet.user.displayName || null;
}

export type SignInTone = "ok" | "warning" | "error" | "pending" | "running";
export type TailscaleAction = "sign-in" | "sign-out";

export interface TailscaleSignInView {
  tone: SignInTone;
  subtitle: string;
  action: TailscaleAction | null;
  signedIn: boolean;
}

function expired(keyExpiry: string | null, now: number): boolean {
  return Boolean(keyExpiry && Date.parse(keyExpiry) <= now);
}

/** Sign in with Tailscale as a status row: what the host node is doing and which button it needs. */
export function tailscaleSignIn(state: HostTailnetState | null, now: number = Date.now()): TailscaleSignInView | null {
  if (!state) return null;
  const view = (tone: SignInTone, subtitle: string, action: TailscaleAction | null = null): TailscaleSignInView => ({
    tone,
    subtitle,
    action,
    signedIn: tone === "ok",
  });
  switch (state.status) {
    case "missing":
      return view("warning", T.missing);
    case "off":
      return view("pending", state.tailscaleDetected && state.mode === "auto" ? T.tailscaleRunning : T.off, "sign-in");
    case "starting":
      return view("running", T.starting);
    case "needs_login":
      return view("pending", expired(state.keyExpiry, now) ? T.expired : T.needsLogin, "sign-in");
    case "running":
      if (state.control === "account") return view("ok", T.account(state.hostname ?? ""));
      return view("ok", T.signedIn(state.user?.loginName ?? state.user?.displayName ?? "", state.hostname ?? ""), "sign-out");
    case "error":
      return view("error", state.error ? T.failed(state.error) : T.error, "sign-in");
  }
}
