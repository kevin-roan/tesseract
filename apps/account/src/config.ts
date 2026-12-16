import { join, resolve } from "node:path";
import { ACCOUNT_DEFAULT_PORT, DEFAULT_ACCOUNT_URL, TESSERACT_NET_DEFAULT_DOMAIN } from "@tesseract/protocol";

export const APPLE_ISSUER = "https://appleid.apple.com";
export const APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys";
export const SIGNING_KEY_FILE = "signing-key.pem";

export type RateLimit = { max: number; windowMs: number };

export type Config = {
  host: string;
  port: number;
  dataDir: string;
  dbPath: string;
  headscaleUrl: string;
  headscaleApiKey: string;
  loginServer: string;
  netDomain: string;
  appleAudiences: string[];
  appleJwksUrl: string;
  demoEmail: string | null;
  demoPassword: string | null;
  trustProxy: boolean;
  /** `ACCOUNT_SIGNING_KEY` (PKCS8 PEM or base64); null means load or generate `signingKeyPath`. */
  signingKey: string | null;
  signingKeyPath: string;
  /** Issuer (`iss`) of claim assertions; must equal the controllers' `TESSERACT_ACCOUNT_URL`. */
  publicUrl: string;
  /** True when `ACCOUNT_PUBLIC_URL` is unset and `publicUrl` fell back to `DEFAULT_ACCOUNT_URL`. */
  publicUrlIsDefault: boolean;
  signInLimit: RateLimit;
  signUpLimit: RateLimit;
  /** Per account, shared by device keys and device assertions. */
  accountLimit: RateLimit;
};

type Env = Record<string, string | undefined>;

function value(env: Env, name: string): string | null {
  const raw = env[name]?.trim();
  return raw ? raw : null;
}

function required(env: Env, name: string): string {
  const raw = value(env, name);
  if (!raw) throw new Error(`${name} is required`);
  return raw;
}

function port(raw: string | null): number {
  if (!raw) return ACCOUNT_DEFAULT_PORT;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) throw new Error(`ACCOUNT_PORT is not a port: ${raw}`);
  return parsed;
}

function stripSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function publicUrl(raw: string | null): string {
  if (!raw) return DEFAULT_ACCOUNT_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`ACCOUNT_PUBLIC_URL is not a URL: ${raw}`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error(`ACCOUNT_PUBLIC_URL must be http(s): ${raw}`);
  return stripSlash(raw);
}

export function loadConfig(env: Env = process.env): Config {
  const dataDir = resolve(value(env, "ACCOUNT_DATA_DIR") ?? "./data");
  const publicUrlRaw = value(env, "ACCOUNT_PUBLIC_URL");
  return {
    host: value(env, "ACCOUNT_HOST") ?? "0.0.0.0",
    port: port(value(env, "ACCOUNT_PORT")),
    dataDir,
    dbPath: join(dataDir, "account.sqlite"),
    headscaleUrl: stripSlash(required(env, "ACCOUNT_HEADSCALE_URL")),
    headscaleApiKey: required(env, "ACCOUNT_HEADSCALE_API_KEY"),
    loginServer: stripSlash(required(env, "ACCOUNT_LOGIN_SERVER")),
    netDomain: value(env, "ACCOUNT_NET_DOMAIN") ?? TESSERACT_NET_DEFAULT_DOMAIN,
    appleAudiences: (value(env, "ACCOUNT_APPLE_AUDIENCES") ?? "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
    appleJwksUrl: value(env, "ACCOUNT_APPLE_JWKS_URL") ?? APPLE_JWKS_URL,
    demoEmail: value(env, "ACCOUNT_DEMO_EMAIL"),
    demoPassword: value(env, "ACCOUNT_DEMO_PASSWORD"),
    trustProxy: value(env, "ACCOUNT_TRUST_PROXY") === "1",
    signingKey: value(env, "ACCOUNT_SIGNING_KEY"),
    signingKeyPath: join(dataDir, SIGNING_KEY_FILE),
    publicUrl: publicUrl(publicUrlRaw),
    publicUrlIsDefault: !publicUrlRaw,
    signInLimit: { max: 10, windowMs: 60_000 },
    signUpLimit: { max: 5, windowMs: 60_000 },
    accountLimit: { max: 30, windowMs: 60 * 60_000 },
  };
}
