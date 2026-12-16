export const ACCOUNT = {
  /** Account service base URL (apps/account) at runtime; the Account preferences can save another one. */
  urlEnv: "TESSERACT_ACCOUNT_URL",
  sessionFile: "account-session.json",
  timeoutMs: 15_000,
  fileMode: 0o600,
} as const;

export const ACCOUNT_ERROR_CODES = {
  invalidResponse: "invalid_response",
  unreachable: "unreachable",
  unauthorized: "unauthorized",
} as const;

/** Env the sandbox controller and the host daemons get so phones signed in to the same account can claim them (ADR 0016 §2). */
export const ACCOUNT_CLAIM_ENV = {
  accountId: "TESSERACT_ACCOUNT_ID",
  accountUrl: "TESSERACT_ACCOUNT_URL",
  accountKeys: "TESSERACT_ACCOUNT_KEYS",
} as const;
