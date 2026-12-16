import {
  CLAIM_ASSERTION_ALG,
  CLAIM_ASSERTION_MAX_LIFETIME_SECONDS,
  CLAIM_ASSERTION_TTL_SECONDS,
  CLAIM_ASSERTION_TYP,
  CLAIM_CLOCK_SKEW_SECONDS,
} from "./constants";
import { base64ToBytes, bytesToBase64, bytesToBase64Url, bytesToUtf8, utf8ToBytes } from "./base64";
import { AccountKeySchema, type AccountKey, type AccountKeys, type ClaimService } from "./schemas/account";
import {
  ClaimAssertionHeaderSchema,
  ClaimAssertionPayloadSchema,
  ClaimRequestSchema,
  TailnetClaimRequestSchema,
  type ClaimAssertionHeader,
  type ClaimAssertionPayload,
} from "./schemas/claim";
import type { ParseResult } from "./url";

/**
 * Claim assertions (ADR 0016): a compact JWS signed with the account service's Ed25519 key.
 * The account service signs, controllers verify; the mobile app only forwards the string.
 * WebCrypto only (`crypto.subtle`, Bun and Node 20+); nothing here runs at import time, so Hermes can import the module.
 */

const ED25519 = { name: "Ed25519" } as const;
const RAW_PUBLIC_KEY_BYTES = 32;
const SIGNATURE_BYTES = 64;
const KID_HEX_LENGTH = 16;
const JTI_BYTES = 16;
const PEM_LABEL = "PRIVATE KEY";
const PEM_PATTERN = /-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/;

/** Ed25519 public key as a JWK (RFC 8037). */
export type Ed25519PublicJwk = { kty: "OKP"; crv: "Ed25519"; x: string };

export type ClaimSigningKeyInput = CryptoKey | string | Uint8Array;

/** A loaded signing key: the private key, its raw 32-byte public key, and its `kid`. */
export type ClaimSigningKey = { privateKey: CryptoKey; publicKey: Uint8Array; kid: string };

export type DecodedClaimAssertion = {
  header: ClaimAssertionHeader;
  payload: ClaimAssertionPayload;
};

export type ClaimVerifyErrorCode = "invalid_assertion" | "wrong_audience" | "wrong_account";

/** Why verification failed; `unknown_kid` tells a controller to refetch `GET /v1/keys` (rate limited). */
export type ClaimVerifyReason =
  | "malformed"
  | "unknown_kid"
  | "bad_signature"
  | "lifetime_too_long"
  | "expired"
  | "not_yet_valid"
  | "wrong_issuer"
  | "wrong_service"
  | "wrong_audience"
  | "wrong_account";

export type ClaimVerifyError = { code: ClaimVerifyErrorCode; reason: ClaimVerifyReason; message: string; kid?: string };

export type ClaimVerifyResult = { ok: true; value: DecodedClaimAssertion } | { ok: false; error: ClaimVerifyError };

export type ClaimVerifyExpectations = {
  /** Configured account URL (`TESSERACT_ACCOUNT_URL`); trailing slashes are ignored. */
  iss: string;
  /** Owner account id (`TESSERACT_ACCOUNT_ID`). */
  sub: string;
  /** This controller's tailnet hostname; an FQDN is reduced to its first label, compared case-insensitively. */
  aud: string;
  /** This daemon's role. */
  svc: ClaimService;
  /** Current time, `Date` or epoch milliseconds. Defaults to `Date.now()`. */
  now?: Date | number;
  /** Tolerated clock skew in seconds. Defaults to `CLAIM_CLOCK_SKEW_SECONDS`. */
  skewSeconds?: number;
};

export type ClaimPayloadInput = {
  iss: string;
  sub: string;
  aud: string;
  svc: ClaimService;
  cnm: string;
  now?: Date | number;
  ttlSeconds?: number;
};

const toBuffer = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => new Uint8Array(bytes);

const epochSeconds = (now: Date | number | undefined): number => {
  const ms = now === undefined ? Date.now() : typeof now === "number" ? now : now.getTime();
  return Math.floor(ms / 1000);
};

const normalizeIssuer = (url: string): string => url.trim().replace(/\/+$/, "");

/** The `aud` form of a tailnet hostname: first DNS label, lowercase (`Sandbox.tesseract.internal.` -> `sandbox`). */
export function normalizeClaimAudience(hostname: string): string {
  return (hostname.trim().split(".")[0] ?? "").toLowerCase();
}

/** First 16 hex chars of the SHA-256 of the raw 32-byte public key. */
export async function kidForPublicKey(publicKey: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", toBuffer(publicKey)));
  let hex = "";
  for (const byte of digest) hex += byte.toString(16).padStart(2, "0");
  return hex.slice(0, KID_HEX_LENGTH);
}

/** Ed25519 public JWK (`kty: OKP`) of a raw 32-byte public key. */
export function publicKeyToJwk(publicKey: Uint8Array): Ed25519PublicJwk {
  return { kty: "OKP", crv: "Ed25519", x: bytesToBase64Url(publicKey) };
}

/** Raw 32-byte public key from an extractable public `CryptoKey`, a JWK (`x`), or a base64url string. */
export async function publicKeyToRaw(key: CryptoKey | { x?: string } | string): Promise<Uint8Array> {
  let raw: Uint8Array | null;
  if (typeof key === "string") raw = base64ToBytes(key);
  else if ("x" in key) raw = typeof key.x === "string" ? base64ToBytes(key.x) : null;
  else raw = new Uint8Array(await crypto.subtle.exportKey("raw", key as CryptoKey));
  if (!raw || raw.length !== RAW_PUBLIC_KEY_BYTES) throw new Error("Invalid Ed25519 public key");
  return raw;
}

/** The `GET /v1/keys` entry of a public key. */
export async function accountKeyFromPublicKey(publicKey: Uint8Array | CryptoKey): Promise<AccountKey> {
  const raw = publicKey instanceof Uint8Array ? publicKey : await publicKeyToRaw(publicKey);
  return { kid: await kidForPublicKey(raw), alg: CLAIM_ASSERTION_ALG, publicKey: bytesToBase64Url(raw) };
}

/** PKCS8 DER bytes from a PEM block or bare base64 (`ACCOUNT_SIGNING_KEY`); null when neither. */
export function pkcs8FromText(text: string): Uint8Array<ArrayBuffer> | null {
  const pem = PEM_PATTERN.exec(text);
  if (pem && pem[1] !== PEM_LABEL) return null;
  const body = (pem ? pem[2] ?? "" : text).replace(/\s+/g, "");
  if (!body) return null;
  return base64ToBytes(body);
}

/** PEM (`-----BEGIN PRIVATE KEY-----`) of PKCS8 DER bytes, 64-column lines. */
export function pkcs8ToPem(pkcs8: Uint8Array): string {
  const lines = bytesToBase64(pkcs8).match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${PEM_LABEL}-----\n${lines.join("\n")}\n-----END ${PEM_LABEL}-----\n`;
}

function pkcs8Bytes(input: string | Uint8Array): Uint8Array<ArrayBuffer> {
  const bytes = typeof input === "string" ? pkcs8FromText(input) : toBuffer(input);
  if (!bytes || bytes.length === 0) throw new Error("Invalid PKCS8 signing key");
  return bytes;
}

/** Loads a PKCS8 signing key (PEM, base64 or DER) and derives its public key and `kid`. */
export async function importClaimSigningKey(input: string | Uint8Array): Promise<ClaimSigningKey> {
  const der = pkcs8Bytes(input);
  const extractable = await crypto.subtle.importKey("pkcs8", der, ED25519, true, ["sign"]);
  const jwk = (await crypto.subtle.exportKey("jwk", extractable)) as { x?: string };
  if (typeof jwk.x !== "string") throw new Error("This runtime cannot derive the Ed25519 public key");
  const publicKey = await publicKeyToRaw(jwk.x);
  const privateKey = await crypto.subtle.importKey("pkcs8", der, ED25519, false, ["sign"]);
  return { privateKey, publicKey, kid: await kidForPublicKey(publicKey) };
}

/** A fresh signing key, plus its PKCS8 PEM to persist (`ACCOUNT_DATA_DIR/signing-key.pem`, mode 0600). */
export async function generateClaimSigningKey(): Promise<ClaimSigningKey & { pkcs8Pem: string }> {
  const pair = (await crypto.subtle.generateKey(ED25519, true, ["sign", "verify"])) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const loaded = await importClaimSigningKey(pkcs8);
  return { ...loaded, pkcs8Pem: pkcs8ToPem(pkcs8) };
}

/** A verify-only `CryptoKey` for one `AccountKey`. */
export async function importClaimVerifyKey(key: AccountKey): Promise<CryptoKey> {
  const raw = await publicKeyToRaw(key.publicKey);
  return crypto.subtle.importKey("raw", toBuffer(raw), ED25519, false, ["verify"]);
}

/** A random 16-byte base64url `jti`. */
export function newClaimJti(): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(JTI_BYTES)));
}

/** Payload with `iat = now`, `exp = iat + ttl` (default `CLAIM_ASSERTION_TTL_SECONDS`), a fresh `jti` and a normalized `aud`. */
export function createClaimAssertionPayload(input: ClaimPayloadInput): ClaimAssertionPayload {
  const iat = epochSeconds(input.now);
  return ClaimAssertionPayloadSchema.parse({
    iss: normalizeIssuer(input.iss),
    sub: input.sub,
    aud: normalizeClaimAudience(input.aud),
    svc: input.svc,
    cnm: input.cnm,
    iat,
    exp: iat + (input.ttlSeconds ?? CLAIM_ASSERTION_TTL_SECONDS),
    jti: newClaimJti(),
  });
}

const encodeSegment = (value: unknown): string => bytesToBase64Url(utf8ToBytes(JSON.stringify(value)));

/** Signs `payload` into a compact JWS `header.payload.signature`. Throws when the payload does not match the schema. */
export async function signClaimAssertion(
  privateKey: ClaimSigningKeyInput,
  kid: string,
  payload: ClaimAssertionPayload,
): Promise<string> {
  const header = ClaimAssertionHeaderSchema.parse({ alg: CLAIM_ASSERTION_ALG, kid, typ: CLAIM_ASSERTION_TYP });
  const body = ClaimAssertionPayloadSchema.parse(payload);
  const key =
    typeof privateKey === "string" || privateKey instanceof Uint8Array
      ? await crypto.subtle.importKey("pkcs8", pkcs8Bytes(privateKey), ED25519, false, ["sign"])
      : privateKey;
  const signingInput = `${encodeSegment(header)}.${encodeSegment(body)}`;
  const signature = new Uint8Array(await crypto.subtle.sign(ED25519, key, utf8ToBytes(signingInput)));
  return `${signingInput}.${bytesToBase64Url(signature)}`;
}

type SplitAssertion = DecodedClaimAssertion & { signingInput: string; signature: Uint8Array<ArrayBuffer> };

function splitClaimAssertion(token: string): ParseResult<SplitAssertion, "invalid_assertion"> {
  const fail = (message: string) => ({ ok: false as const, error: { code: "invalid_assertion" as const, message } });
  const parts = token.trim().split(".");
  if (parts.length !== 3) return fail("Assertion is not a compact JWS");
  const [headerPart = "", payloadPart = "", signaturePart = ""] = parts;
  const parseSegment = (segment: string): unknown => {
    const bytes = base64ToBytes(segment);
    if (!bytes || bytes.length === 0) return undefined;
    try {
      return JSON.parse(bytesToUtf8(bytes)) as unknown;
    } catch {
      return undefined;
    }
  };
  const header = ClaimAssertionHeaderSchema.safeParse(parseSegment(headerPart));
  if (!header.success) return fail("Assertion header is invalid");
  const payload = ClaimAssertionPayloadSchema.safeParse(parseSegment(payloadPart));
  if (!payload.success) return fail("Assertion payload is invalid");
  const signature = base64ToBytes(signaturePart);
  if (!signature || signature.length !== SIGNATURE_BYTES) return fail("Assertion signature is invalid");
  return { ok: true, value: { header: header.data, payload: payload.data, signingInput: `${headerPart}.${payloadPart}`, signature } };
}

/** Decodes header and payload without checking the signature or any claim. Never trust the result on its own. */
export function decodeClaimAssertion(token: string): ParseResult<DecodedClaimAssertion, "invalid_assertion"> {
  const split = splitClaimAssertion(token);
  return split.ok ? { ok: true, value: { header: split.value.header, payload: split.value.payload } } : split;
}

/**
 * Verifies signature, lifetime, issuer, subject, audience and service.
 * Replay (`jti`) is the caller's job: remember `payload.jti` until `payload.exp` and answer `assertion_replayed`.
 */
export async function verifyClaimAssertion(
  token: string,
  keys: AccountKeys,
  expectations: ClaimVerifyExpectations,
): Promise<ClaimVerifyResult> {
  const fail = (code: ClaimVerifyErrorCode, reason: ClaimVerifyReason, message: string, kid?: string): ClaimVerifyResult => ({
    ok: false,
    error: kid === undefined ? { code, reason, message } : { code, reason, message, kid },
  });
  const split = splitClaimAssertion(token);
  if (!split.ok) return fail("invalid_assertion", "malformed", split.error.message);
  const { header, payload, signingInput, signature } = split.value;

  const candidates = keys.keys.filter((key) => key.kid === header.kid && AccountKeySchema.safeParse(key).success);
  if (candidates.length === 0) return fail("invalid_assertion", "unknown_kid", `Unknown signing key ${header.kid}`, header.kid);
  let valid = false;
  for (const candidate of candidates) {
    try {
      const key = await importClaimVerifyKey(candidate);
      if (await crypto.subtle.verify(ED25519, key, signature, utf8ToBytes(signingInput))) {
        valid = true;
        break;
      }
    } catch {
      // An unusable pinned key is treated like a wrong one.
    }
  }
  if (!valid) return fail("invalid_assertion", "bad_signature", "Assertion signature does not verify", header.kid);

  const now = epochSeconds(expectations.now);
  const skew = expectations.skewSeconds ?? CLAIM_CLOCK_SKEW_SECONDS;
  if (payload.exp <= payload.iat || payload.exp - payload.iat > CLAIM_ASSERTION_MAX_LIFETIME_SECONDS) {
    return fail("invalid_assertion", "lifetime_too_long", `Assertion lifetime must be 1..${CLAIM_ASSERTION_MAX_LIFETIME_SECONDS} s`);
  }
  if (payload.exp + skew <= now) return fail("invalid_assertion", "expired", "Assertion has expired");
  if (payload.iat - skew > now) return fail("invalid_assertion", "not_yet_valid", "Assertion is issued in the future");
  if (normalizeIssuer(payload.iss) !== normalizeIssuer(expectations.iss)) {
    return fail("invalid_assertion", "wrong_issuer", "Assertion comes from another account service");
  }
  if (payload.sub !== expectations.sub) return fail("wrong_account", "wrong_account", "Assertion is for another account");
  if (payload.aud.toLowerCase() !== normalizeClaimAudience(expectations.aud)) {
    return fail("wrong_audience", "wrong_audience", "Assertion is for another device");
  }
  if (payload.svc !== expectations.svc) return fail("wrong_audience", "wrong_service", "Assertion is for another service on this device");
  return { ok: true, value: { header, payload } };
}

export type ParsedClaimRequest = { mode: "assertion"; assertion: string } | { mode: "tailnet" };

/**
 * Reads a `POST /v1/auth/claim` body: an empty body (`undefined`, `null`, `""`, `{}`) or `{ mode: "tailnet" }` asks for
 * tailnet auto-pairing (ADR 0017); `{ assertion }` is an account-service claim (ADR 0016). Null when it is neither.
 */
export function parseClaimRequest(body: unknown): ParsedClaimRequest | null {
  if (body === undefined || body === null || body === "") return { mode: "tailnet" };
  if (typeof body === "object" && !Array.isArray(body) && Object.keys(body).length === 0) return { mode: "tailnet" };
  if (TailnetClaimRequestSchema.safeParse(body).success) return { mode: "tailnet" };
  const assertion = ClaimRequestSchema.safeParse(body);
  return assertion.success ? { mode: "assertion", assertion: assertion.data.assertion } : null;
}
