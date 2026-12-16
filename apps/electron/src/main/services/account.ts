import { join } from "node:path";
import { app } from "electron";
import { ACCOUNT, AccountService, AccountStore, type AccountClaim } from "../../core/account";
import type { AccountState } from "../../shared/contracts/account";
import { broadcast } from "../ipc/_framework/events";
import { tokenCipher } from "./token-cipher";

type AccountListener = (next: AccountState, previous: AccountState) => void;
type ClaimListener = (claim: AccountClaim | null) => void;

let service: AccountService | null = null;
let last: AccountState | null = null;
let lastClaim: string | null = null;
const listeners = new Set<AccountListener>();
const claimListeners = new Set<ClaimListener>();

function buildUrl(): string | null {
  // Replaced at build time by electron.vite.config.ts `define`.
  const stamped: unknown = import.meta.env.TESSERACT_BUILD_ACCOUNT_URL;
  return typeof stamped === "string" && stamped ? stamped : null;
}

function publishClaim(): void {
  const claim = service?.claim() ?? null;
  const key = claim ? JSON.stringify(claim) : null;
  if (key === lastClaim) return;
  lastClaim = key;
  for (const listener of claimListeners) listener(claim);
}

/** The desktop's Tesseract account; its session token is sealed with `safeStorage` in userData. */
export function accountService(): AccountService {
  service ??= new AccountService({
    store: new AccountStore(join(app.getPath("userData"), ACCOUNT.sessionFile), tokenCipher),
    envUrl: process.env[ACCOUNT.urlEnv] ?? null,
    buildUrl: buildUrl(),
    onChange: (state) => {
      const previous = last ?? state;
      last = state;
      broadcast("account", "state", state);
      for (const listener of listeners) listener(state, previous);
      publishClaim();
    },
  });
  return service;
}

export function onAccountChanged(listener: AccountListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Fires when the owner id, issuer URL or pinned keys the sandbox and host daemons trust change (ADR 0016 §2g). */
export function onAccountClaimChanged(listener: ClaimListener): () => void {
  claimListeners.add(listener);
  return () => {
    claimListeners.delete(listener);
  };
}
