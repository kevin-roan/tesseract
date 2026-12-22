# ADR 0016: Zero-setup Tesseract Network

- **Status:** Accepted
- **Date:** 2026-11-27
- **Supersedes in part:** [ADR 0014](0014-embedded-tailnet-and-tesseract-accounts.md) (account URL configuration,
  pairing on the Tesseract Network)

## Context

[ADR 0014](0014-embedded-tailnet-and-tesseract-accounts.md) shipped Tesseract accounts (`apps/account`), Headscale
(`infra/headscale`), the embedded `tsnet` node (`native/tailnet`), mobile sign-in, the desktop host tailnet and the
`tesseract-net` sandbox mode. A regular user still has to type the account service URL, pick a reachability mode, and
pair the phone with each controller by scanning a QR code (or pasting a `tesseract://` link). Onboarding copy still
asks for Tailscale.

The goal is: **install, sign in, the phone controls the sandbox and the host.** No Tailscale, no typed server URL, no
QR. Sign-in methods stay email + password and Sign in with Apple. The hosted domain is not chosen yet.

The phone and the desktop signed in to the same account already see each other on the tailnet (policy
`autogroup:member -> autogroup:self:*`). What is missing is a controller credential: reaching the port is not the
same as being allowed to use it, and controllers have no idea what a Tesseract account is.

## Decision

### 1. Built-in account URL

`@tesseract/protocol` exports `DEFAULT_ACCOUNT_URL = "https://account.tesseract.invalid"`: one literal, the single
place to change once the domain exists. `.invalid` (RFC 2606) never resolves, so `isPlaceholderAccountUrl(url)` (host
ends in `.invalid`) tells a build without a configured service apart from a network error.

Resolution order everywhere (`resolveAccountUrl(override, buildValue)`):

1. user override (desktop Preferences saved URL);
2. build/env value: desktop `TESSERACT_ACCOUNT_URL` at runtime or stamped at build time; mobile
   `EXPO_PUBLIC_ACCOUNT_URL`;
3. `DEFAULT_ACCOUNT_URL`.

When the resolved URL is a placeholder, the UIs show "Account service not configured in this build" instead of
attempting a request. Users never see a server URL field by default; the desktop keeps it under an
"Advanced / custom server" disclosure.

### 2. Same account = paired (claim flow)

```
phone                         account service                   controller (sandbox / host)
  | GET /v1/devices  ------------>|                                    |
  | POST /v1/devices/assertion -->| checks node owner + kind,          |
  |   { deviceId, service,        | signs Ed25519 JWS (120 s)          |
  |     clientName }        <-----| { assertion, expiresAt }           |
  | POST /v1/auth/claim { assertion } over the tailnet ---------------->|
  |                                                 verifies sig, exp, |
  |                                       jti, sub, aud, svc; issues   |
  |   <------------------------------------ { token, deviceId, name }  |
  | saves the machine like a QR pairing                                |
```

**a. Signing key.** The account service holds an Ed25519 key: `ACCOUNT_SIGNING_KEY` (PKCS8, PEM or bare base64) or,
when absent, a key generated once and persisted in `ACCOUNT_DATA_DIR/signing-key.pem` (mode 0600).
`kid` = first 16 hex chars of SHA-256 of the raw 32-byte public key (`kidForPublicKey`).

**b. Public keys.** `GET /v1/keys` (no auth) → `AccountKeys { keys: [{ kid, alg: "EdDSA", publicKey }] }`,
`publicKey` = raw 32-byte key, base64url. A list, so a key can be rotated by publishing the new one first.

**c. Assertions.** `POST /v1/devices/assertion` (session bearer), body
`DeviceAssertionRequest { deviceId, service: "sandbox" | "host-shell" | "host-workspace", clientName (1..64) }`,
→ `DeviceAssertion { assertion, expiresAt }`. `deviceId` is the Headscale node id from `GET /v1/devices`. The service
checks that the node belongs to the caller's account and that its kind fits the service (`sandbox` → kind `sandbox`;
`host-shell` / `host-workspace` → kind `desktop` or `server`); otherwise 403. Demo accounts may only target kind
`sandbox`. Assertions and device keys are rate limited per account (30/hour).

**d. Format.** Compact JWS `base64url(header).base64url(payload).base64url(signature)`:

- header `{ alg: "EdDSA", kid, typ: "tesseract-claim+jwt" }` (`ClaimAssertionHeader`);
- payload `ClaimAssertionPayload { iss, sub, aud, svc, cnm, iat, exp, jti }`: `iss` the account URL, `sub` the account
  id, `aud` the target node's hostname (Headscale given name, first DNS label, lowercase), `svc` the service, `cnm`
  the client name, `iat`/`exp` seconds (`exp = iat + 120`), `jti` random 16 bytes base64url.

Signing and verification share one implementation in `packages/protocol/src/claim.ts` (WebCrypto Ed25519 through
`crypto.subtle`, Bun and Node 20+, no dependency): `createClaimAssertionPayload`, `signClaimAssertion`,
`decodeClaimAssertion`, `verifyClaimAssertion`, `importClaimSigningKey`, `generateClaimSigningKey`,
`accountKeyFromPublicKey`, `kidForPublicKey`, `publicKeyToJwk` / `publicKeyToRaw`. The mobile app never verifies,
it only forwards the string.

**e. Controller claim.** The sandbox controller, the host shell and the host workspace daemon (`apps/controller`) add
`POST /v1/auth/claim` (no bearer, like `/v1/health`; rate limited per remote address, 10/min), body
`ClaimRequest { assertion }` → `ClaimResponse { token, deviceId, name }`. Verification (`verifyClaimAssertion` plus a
replay store):

| Check | Error |
|---|---|
| well-formed JWS, `alg`/`typ` as above, payload matches the schema | 401 `invalid_assertion` |
| signature valid for a `kid` in the trusted keys | 401 `invalid_assertion` (unknown `kid` → refetch keys, see f) |
| `exp` in the future (30 s skew), `iat` not in the future (30 s skew), `0 < exp - iat ≤ 300` | 401 `invalid_assertion` |
| `iss` equals `TESSERACT_ACCOUNT_URL` (trailing slashes ignored) | 401 `invalid_assertion` |
| `sub` equals `TESSERACT_ACCOUNT_ID` | 403 `wrong_account` |
| `aud` equals the controller's own tailnet hostname, case-insensitive | 403 `wrong_audience` |
| `svc` matches this daemon's role | 403 `wrong_audience` (another service on this device) |
| `jti` not seen before (persisted until `exp`) | 401 `assertion_replayed` |

On success the controller issues a **new per-device token** (random 32 bytes base64url), stored as SHA-256 in a
`device_tokens` table (`id, hash, accountId, name, service, createdAt, lastUsedAt`), replacing any previous token with
the same `accountId` + `name` + `service`. `requireAuth` accepts the main token or a device token (constant-time
compare on hashes; `lastUsedAt` updated at most once a minute); tickets and WebSocket auth work with device tokens.
On the host shell a device token stands in for the host token; the PIN step was unchanged at the time (removed
December 2026: the device token alone now opens the host shell).
`GET /v1/auth/devices` → `ControllerDeviceList` and `DELETE /v1/auth/devices/:id` (main token only) let the desktop
list and forget phones. Claim is **disabled** (404 `claim_disabled`) unless `TESSERACT_ACCOUNT_ID` and trusted keys
are configured.

**f. Controller config.** `TESSERACT_ACCOUNT_ID` (owner), `TESSERACT_ACCOUNT_URL` (issuer, must equal `iss`),
`TESSERACT_ACCOUNT_KEYS` (pinned `AccountKeys` JSON, optional). When keys are absent but the URL is set, the controller
fetches `GET /v1/keys` at startup and on an unknown `kid` (at most once per 5 min). Own hostname:
`TESSERACT_HOSTNAME` (sandbox) or `TESSERACT_TAILNET_HOSTNAME` (host shell and host workspace, set by Electron).
Headscale keeps given names unique server-wide and renames a clash (`tesseract-sandbox` -> `tesseract-sandbox-ab12cd34`),
so before a sandbox's first join Electron appends a random `-<8 hex>` suffix to `TESSERACT_HOSTNAME` (kept in the env
file) and the given name, hence `aud`, matches it. The host daemons take theirs from the real tsnet URL.

**g. Desktop.** When signed in, the Electron app writes `TESSERACT_ACCOUNT_ID`, `TESSERACT_ACCOUNT_URL` and
`TESSERACT_ACCOUNT_KEYS` into the sandbox env file in `tesseract-net` mode (next to `TS_AUTHKEY`, passed through
`infra/compose/compose.tesseract-net.yml` to the controller), and into the host shell / host workspace daemon env
(`hostTailnetDaemonEnv`) together with `TESSERACT_TAILNET_HOSTNAME`. An account change restarts the daemons with the
new env.

**h. Phone.** When signed in and the node runs, the app lists `GET /v1/devices` and shows the account's sandbox and
desktop machines ("Your computers"). For each one not yet saved: `POST /v1/devices/assertion` → forward to the
device's tailnet name (the `features/tailnet` forward and URL rewrite; sandbox 7700, host shell 7701, host workspace
7702) → `POST /v1/auth/claim` → save the machine with the returned device token through the same saved-machines code
path a QR pairing uses. The first discovered machine auto-connects after sign-in; others get a Connect button. QR
pairing stays as "Pair manually". On sign-out the app deletes the device tokens it obtained by claim.

### 3. Defaults for regular users

- Desktop onboarding gets an **Account** step (sign in / create account; skippable, recommended) before pairing.
- Sandbox reachability defaults to `tesseract-net` when no Tailscale IP is detected.
- Copy no longer tells users to install Tailscale unless they chose a Tailscale mode.
- Mobile onboarding leads with Sign in / Create account: "Install Tesseract on your computer and sign in with the
  same account".

### 4. Apple-only accounts on the desktop

The desktop has no browser Sign in with Apple yet, so an Apple-only account needs a password there.
`POST /v1/me/password` (session bearer), body `SetPassword { currentPassword?, newPassword (min 10) }` → 204.
`currentPassword` is required only when the account already has a password (wrong → 401 `invalid_credentials`). It
revokes the account's other sessions. The mobile account screen offers "Set password" / "Change password".

### 5. Protocol names

- `ACCOUNT_ROUTES`: `keys` `/v1/keys`, `deviceAssertion` `/v1/devices/assertion`, `password` `/v1/me/password`.
- `restPaths` / `routePatterns.rest`: `authClaim` `/v1/auth/claim`, `authDevices` `/v1/auth/devices`, `authDevice`
  `/v1/auth/devices/:id`.
- Schemas: `AccountKey(s)`, `DeviceAssertionRequest`, `DeviceAssertion`, `SetPassword`, `ClaimService`
  (`schemas/account.ts`); `ClaimAssertionHeader`, `ClaimAssertionPayload`, `ClaimRequest`, `ClaimResponse`,
  `ControllerDevice`, `ControllerDeviceList` (`schemas/claim.ts`).
- Constants: `CLAIM_SERVICES`, `CLAIM_ASSERTION_ALG`, `CLAIM_ASSERTION_TYP`, `CLAIM_ASSERTION_TTL_SECONDS` (120),
  `CLAIM_ASSERTION_MAX_LIFETIME_SECONDS` (300), `CLAIM_CLOCK_SKEW_SECONDS` (30).
- Error codes (`ERROR_CODES` / `ERROR_STATUS`): `claim_disabled` 404, `invalid_assertion` 401,
  `assertion_replayed` 401, `wrong_audience` 403, `wrong_account` 403, `rate_limited` 429, `not_configured` 503.
  `errorCodeForStatus` is unchanged (429 still maps to `bad_request` when a body has no known code).

## Threat model

- **Reach.** The Headscale policy (`autogroup:member -> autogroup:self:*`) only lets an account's devices reach that
  account's devices, so a claim endpoint is not exposed to other accounts or the internet. Claim is still checked as
  if it were public: reach is not authorization.
- **Assertion.** Short-lived (120 s issued, ≤ 300 s accepted), single-use (`jti` replay store), audience-bound
  (`aud` hostname + `svc` role), account-bound (`sub`), issuer-bound (`iss`). A stolen assertion is useful only to
  claim one service on one machine of the same account, once, within two minutes. Algorithm
  confusion is excluded: the header must say `EdDSA` and only pinned or fetched Ed25519 keys are tried.
- **Device tokens.** Per phone and service, stored hashed, revocable from the desktop (`DELETE /v1/auth/devices/:id`),
  replaced on re-claim, deleted by the phone on sign-out. The main token keeps working and is never sent to the phone
  by the claim flow.
- **Account service compromise.** Whoever holds the signing key can mint claims for any account. The key lives only in
  the account service (env or 0600 file); controllers may pin keys (`TESSERACT_ACCOUNT_KEYS`) instead of fetching
  them, so a spoofed `/v1/keys` cannot inject a key on pinned controllers. Key fetches are rate limited.
- **Demo account.** It may only target `sandbox` nodes, so the App Review account cannot claim a host shell or host
  workspace. Per-account rate limits bound assertion and device-key minting.
- **Session theft.** A stolen account session can mint assertions for the account's machines; this is the same trust
  the session already grants (device keys, device list). Signing out revokes the session and the claimed tokens.

## Consequences

- A signed-in phone finds and connects to the account's machines with no QR and no typed URL.
- Controllers learn an owner account id and trust the account service's signing keys; without that config nothing
  changes (claim answers `claim_disabled`).
- Builds ship with a placeholder URL until the hosted domain exists; such builds say so instead of failing.
- Controllers now hold a second credential type (device tokens) next to the main token.

## Out of scope (follow-ups)

- Password reset by email.
- Binding the assertion to the calling node (LocalAPI whois of the remote address must match the account and the
  `cnm`/device).
- Sign in with Apple in the desktop browser.
- Account login from the `tesseract` CLI.
