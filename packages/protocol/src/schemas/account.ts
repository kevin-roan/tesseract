import { z } from "zod";
import { ACCOUNT_DEVICE_KINDS, ACCOUNT_PROVIDERS, CLAIM_ASSERTION_ALG, CLAIM_SERVICES, LIMITS, TAILNET_STATES } from "../constants";
import { TimestampSchema } from "./primitives";

export const AccountProviderSchema = z.enum(ACCOUNT_PROVIDERS);
export type AccountProvider = z.infer<typeof AccountProviderSchema>;

export const AccountDeviceKindSchema = z.enum(ACCOUNT_DEVICE_KINDS);
export type AccountDeviceKind = z.infer<typeof AccountDeviceKindSchema>;

export const AccountEmailSchema = z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(LIMITS.maxAccountEmailLength));
export const AccountPasswordSchema = z.string().min(LIMITS.minAccountPasswordLength).max(LIMITS.maxAccountPasswordLength);
export const AccountDisplayNameSchema = z.string().trim().min(1).max(LIMITS.maxNameLength);
export const TailnetHostnameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, "Invalid device hostname");

export const AccountSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  displayName: z.string().nullable(),
  provider: AccountProviderSchema,
  createdAt: TimestampSchema,
});
export type Account = z.infer<typeof AccountSchema>;

export const AccountSessionSchema = z.object({
  token: z.string(),
  expiresAt: TimestampSchema,
  account: AccountSchema,
});
export type AccountSession = z.infer<typeof AccountSessionSchema>;

export const CreateAccountSchema = z.object({
  email: AccountEmailSchema,
  password: AccountPasswordSchema,
  displayName: AccountDisplayNameSchema.optional(),
});
export type CreateAccount = z.infer<typeof CreateAccountSchema>;

export const PasswordSignInSchema = z.object({
  email: AccountEmailSchema,
  password: z.string().min(1).max(LIMITS.maxAccountPasswordLength),
});
export type PasswordSignIn = z.infer<typeof PasswordSignInSchema>;

export const AppleSignInSchema = z.object({
  identityToken: z.string().min(1).max(8192),
  displayName: AccountDisplayNameSchema.optional(),
});
export type AppleSignIn = z.infer<typeof AppleSignInSchema>;

export const CreateDeviceKeySchema = z.object({
  kind: AccountDeviceKindSchema,
  hostname: TailnetHostnameSchema,
});
export type CreateDeviceKey = z.infer<typeof CreateDeviceKeySchema>;

export const DeviceKeySchema = z.object({
  authKey: z.string(),
  loginServer: z.string(),
  magicDnsSuffix: z.string(),
  hostname: z.string(),
  tags: z.array(z.string()),
  expiresAt: TimestampSchema,
});
export type DeviceKey = z.infer<typeof DeviceKeySchema>;

export const AccountDeviceSchema = z.object({
  id: z.string(),
  hostname: z.string(),
  dnsName: z.string().nullable(),
  ips: z.array(z.string()),
  kind: AccountDeviceKindSchema.nullable(),
  online: z.boolean(),
  lastSeen: TimestampSchema.nullable(),
});
export type AccountDevice = z.infer<typeof AccountDeviceSchema>;

export const AccountDeviceListSchema = z.object({ devices: z.array(AccountDeviceSchema) });
export type AccountDeviceList = z.infer<typeof AccountDeviceListSchema>;

/** Unpadded base64url (RFC 4648 §5). */
export const Base64UrlSchema = z.string().regex(/^[A-Za-z0-9_-]*$/, "Invalid base64url");

/** Controller role a claim assertion targets (`svc`). */
export const ClaimServiceSchema = z.enum(CLAIM_SERVICES);
export type ClaimService = z.infer<typeof ClaimServiceSchema>;

/** One account-service signing key: `publicKey` is the raw 32-byte Ed25519 key in base64url; `kid` is the first 16 hex chars of its SHA-256. */
export const AccountKeySchema = z.object({
  kid: z.string().regex(/^[a-f0-9]{16}$/, "Invalid key id"),
  alg: z.literal(CLAIM_ASSERTION_ALG),
  publicKey: Base64UrlSchema.length(43),
});
export type AccountKey = z.infer<typeof AccountKeySchema>;

/** `GET /v1/keys` (no auth), and the pinned `TESSERACT_ACCOUNT_KEYS` JSON of a controller. */
export const AccountKeysSchema = z.object({ keys: z.array(AccountKeySchema) });
export type AccountKeys = z.infer<typeof AccountKeysSchema>;

/** `POST /v1/devices/assertion`: `deviceId` is the Headscale node id from `GET /v1/devices`. */
export const DeviceAssertionRequestSchema = z.object({
  deviceId: z.string().min(1).max(64),
  service: ClaimServiceSchema,
  clientName: z.string().trim().min(1).max(LIMITS.maxClaimClientNameLength),
});
export type DeviceAssertionRequest = z.infer<typeof DeviceAssertionRequestSchema>;

export const DeviceAssertionSchema = z.object({
  assertion: z.string().min(1).max(LIMITS.maxClaimAssertionLength),
  expiresAt: TimestampSchema,
});
export type DeviceAssertion = z.infer<typeof DeviceAssertionSchema>;

/** `POST /v1/me/password`: `currentPassword` is required only when the account already has a password. Revokes the other sessions. */
export const SetPasswordSchema = z.object({
  currentPassword: z.string().min(1).max(LIMITS.maxAccountPasswordLength).optional(),
  newPassword: AccountPasswordSchema,
});
export type SetPassword = z.infer<typeof SetPasswordSchema>;

export const AccountErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type AccountError = z.infer<typeof AccountErrorSchema>;

export const TailnetStateSchema = z.enum(TAILNET_STATES);
export type TailnetState = z.infer<typeof TailnetStateSchema>;

/**
 * The user owning a tailnet node (Tailscale login, e.g. `me@gmail.com` or `me@github`). `profilePicUrl` is missing
 * when the login has no photo and from older native builds.
 */
export const TailnetUserSchema = z.object({
  loginName: z.string(),
  displayName: z.string(),
  profilePicUrl: z.string().optional(),
});
export type TailnetUser = z.infer<typeof TailnetUserSchema>;

/**
 * A peer of the embedded node. `id` is the stable node id (Taildrop target); `userLoginName` is null for tagged
 * peers, which have no user owner. Fields after `online` are optional for older native builds.
 */
export const TailnetPeerSchema = z.object({
  hostName: z.string(),
  dnsName: z.string().nullable(),
  ips: z.array(z.string()),
  os: z.string().nullable(),
  online: z.boolean(),
  id: z.string().optional(),
  userLoginName: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
});
export type TailnetPeer = z.infer<typeof TailnetPeerSchema>;

/**
 * Status of the embedded tailnet node (`native/tailnet` `StatusJSON`, one line per change from `tesseract-tailnet up`).
 * `authUrl` is set only in `needs_login`: open it in a browser to sign in. `selfUser` is null before login and for
 * tagged nodes. `keyExpiry` is RFC 3339, null when the key never expires. Fields after `peers` are optional for
 * older native builds.
 */
export const TailnetStatusSchema = z.object({
  state: TailnetStateSchema,
  hostName: z.string().nullable(),
  dnsName: z.string().nullable(),
  ips: z.array(z.string()),
  magicDnsSuffix: z.string().nullable(),
  loginServer: z.string().nullable(),
  error: z.string().nullable(),
  peers: z.array(TailnetPeerSchema),
  authUrl: z.string().nullable().optional(),
  nodeId: z.string().nullable().optional(),
  selfUser: TailnetUserSchema.nullable().optional(),
  keyExpiry: TimestampSchema.nullable().optional(),
});
export type TailnetStatus = z.infer<typeof TailnetStatusSchema>;

/** `WhoIs(remoteAddr)` of the native library: `user` is null for tagged nodes; both are null for unknown addresses. */
export const TailnetWhoIsSchema = z.object({
  user: TailnetUserSchema.nullable(),
  node: z
    .object({
      id: z.string(),
      name: z.string(),
      hostName: z.string(),
      tags: z.array(z.string()),
    })
    .nullable(),
});
export type TailnetWhoIs = z.infer<typeof TailnetWhoIsSchema>;

/** One entry of `FileTargets()`: a peer that accepts Taildrop files. */
export const TailnetFileTargetSchema = z.object({
  id: z.string(),
  hostName: z.string(),
  dnsName: z.string().nullable(),
  os: z.string().nullable(),
  online: z.boolean(),
});
export type TailnetFileTarget = z.infer<typeof TailnetFileTargetSchema>;
export const TailnetFileTargetListSchema = z.array(TailnetFileTargetSchema);

/** One entry of `WaitingFiles()`: a received Taildrop file not yet picked up. */
export const TailnetWaitingFileSchema = z.object({
  name: z.string(),
  size: z.number().int().nonnegative(),
});
export type TailnetWaitingFile = z.infer<typeof TailnetWaitingFileSchema>;
export const TailnetWaitingFileListSchema = z.array(TailnetWaitingFileSchema);
