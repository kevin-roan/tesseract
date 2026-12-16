import { z } from "zod";
import { CLAIM_ASSERTION_ALG, CLAIM_ASSERTION_TYP, LIMITS } from "../constants";
import { ClaimServiceSchema } from "./account";
import { TimestampSchema } from "./primitives";

/** JWS protected header of a claim assertion. */
export const ClaimAssertionHeaderSchema = z.object({
  alg: z.literal(CLAIM_ASSERTION_ALG),
  kid: z.string().min(1).max(64),
  typ: z.literal(CLAIM_ASSERTION_TYP),
});
export type ClaimAssertionHeader = z.infer<typeof ClaimAssertionHeaderSchema>;

const NumericDateSchema = z.number().int().nonnegative();

/**
 * Payload of a claim assertion, signed by the account service (ADR 0016).
 * `aud` is the target node's tailnet hostname (first DNS label, lowercase); `iat`/`exp` are seconds since the epoch.
 */
export const ClaimAssertionPayloadSchema = z.object({
  iss: z.string().min(1).max(2048),
  sub: z.string().min(1).max(128),
  aud: z.string().min(1).max(253),
  svc: ClaimServiceSchema,
  cnm: z.string().min(1).max(LIMITS.maxClaimClientNameLength),
  iat: NumericDateSchema,
  exp: NumericDateSchema,
  jti: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, "Invalid jti"),
});
export type ClaimAssertionPayload = z.infer<typeof ClaimAssertionPayloadSchema>;

/** `POST /v1/auth/claim` on a controller (no bearer). */
export const ClaimRequestSchema = z.object({
  assertion: z.string().min(1).max(LIMITS.maxClaimAssertionLength),
});
export type ClaimRequest = z.infer<typeof ClaimRequestSchema>;

/** `POST /v1/auth/claim` in tailnet mode (ADR 0017); an empty body means the same. The controller identifies the caller by tailnet whois. */
export const TailnetClaimRequestSchema = z.object({ mode: z.literal("tailnet") });
export type TailnetClaimRequest = z.infer<typeof TailnetClaimRequestSchema>;

/** `token` is a new per-device bearer token; `deviceId` identifies it in `GET /v1/auth/devices`; `name` is the controller's name. */
export const ClaimResponseSchema = z.object({
  token: z.string().min(1),
  deviceId: z.string().min(1),
  name: z.string(),
});
export type ClaimResponse = z.infer<typeof ClaimResponseSchema>;

/** A per-device token a controller issued through a claim (the token itself is never returned). */
export const ControllerDeviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  accountId: z.string(),
  service: ClaimServiceSchema,
  createdAt: TimestampSchema,
  lastUsedAt: TimestampSchema.nullable(),
});
export type ControllerDevice = z.infer<typeof ControllerDeviceSchema>;

export const ControllerDeviceListSchema = z.object({ devices: z.array(ControllerDeviceSchema) });
export type ControllerDeviceList = z.infer<typeof ControllerDeviceListSchema>;
