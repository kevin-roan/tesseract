import type { Account, AccountDevice } from "@tesseract/protocol";
import type { DefineContract } from "../ipc-types";

/** Where the account service URL came from (ADR 0016 §1): Preferences, `TESSERACT_ACCOUNT_URL`, the build, or `DEFAULT_ACCOUNT_URL`. */
export type AccountServerSource = "saved" | "env" | "build" | "default";

/** The desktop's Tesseract account (docs/adr/0014-embedded-tailnet-and-tesseract-accounts.md, 0016). */
export interface AccountState {
  /** Account service base URL: saved, else `TESSERACT_ACCOUNT_URL`, else the build-stamped one, else `DEFAULT_ACCOUNT_URL`. */
  serverUrl: string;
  serverSource: AccountServerSource;
  /** True when `serverUrl` is a placeholder (`*.invalid`): this build has no account service configured. */
  placeholder: boolean;
  account: Account | null;
  expiresAt: string | null;
  /** False when the session can't be encrypted (no keychain): it then lasts until the app quits. */
  persisted: boolean;
  error: string | null;
}

export type AccountContract = DefineContract<{
  methods: {
    state(): AccountState;
    setServer(url: string): AccountState;
    signIn(email: string, password: string): AccountState;
    signUp(email: string, password: string, displayName?: string): AccountState;
    signOut(): AccountState;
    refresh(): AccountState;
    devices(): AccountDevice[];
    removeDevice(id: string): AccountDevice[];
    deleteAccount(): AccountState;
  };
  events: {
    state: AccountState;
  };
}>;
