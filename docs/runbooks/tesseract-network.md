# Run the Tesseract Network (Headscale + account service)

The Tesseract Network ([ADR 0014](../adr/0014-embedded-tailnet-and-tesseract-accounts.md),
[ADR 0016](../adr/0016-zero-setup-tesseract-network.md)) needs two hosted services: a Headscale control server
and the account service (`apps/account`). Both live in one compose stack, `infra/headscale/`, together with a
Caddy TLS proxy. This runbook puts them on one Linux VPS under a single domain.

## What you need

- A VPS with a public IPv4 (IPv6 optional), Debian or Ubuntu, and SSH access as root or as a user with
  passwordless sudo. Docker is installed by `deploy` when missing.
- A domain you control (`example.com` below). The stack uses two names under it:
  - `account.example.com`: the account service. This is what the apps call (`EXPO_PUBLIC_ACCOUNT_URL`,
    `TESSERACT_ACCOUNT_URL`, `DEFAULT_ACCOUNT_URL`) and the `iss` of claim assertions (`ACCOUNT_PUBLIC_URL`).
  - `net.example.com`: Headscale. This is `TESSERACT_LOGIN_SERVER`, the URL every node logs in to. The account
    service hands it to clients, so no app is configured with it.
- Open ports: TCP 80 and 443 (TLS and ACME), UDP 3478 (STUN for the embedded DERP relay). `deploy` opens them
  when `ufw` is active; open them in your cloud provider's firewall yourself.
- On your workstation: a checkout of this repository, Docker (to build the account image), `ssh`, `rsync`, `git`
  and `curl`.

The MagicDNS domain (`TESSERACT_NET_DOMAIN`, default `tesseract.internal`) only exists inside the tailnet. It needs
no DNS records, and it must not be a parent of the Headscale host name.

## 1. DNS (once)

Create two A records pointing at the VPS's public IPv4 (and AAAA records if it has IPv6):

| Name | Type | Value |
|---|---|---|
| `account.example.com` | A | VPS IPv4 |
| `net.example.com` | A | VPS IPv4 |

Check from your workstation before deploying: `dig +short account.example.com net.example.com`. Both must print
the VPS address, or Let's Encrypt cannot issue certificates. `bootstrap` checks this too and stops if they do
not resolve to the machine's public IP (`--skip-dns-check` continues with a warning, for example while DNS is
still propagating; Caddy keeps retrying certificates).

Different subdomains: set `ACCOUNT_SUBDOMAIN` / `NET_SUBDOMAIN` in the remote `.env`.

## 2. Deploy

From the repository root on your workstation:

```sh
infra/headscale/deploy --host root@203.0.113.10 --domain example.com --email ops@example.com --dry-run
infra/headscale/deploy --host root@203.0.113.10 --domain example.com --email ops@example.com \
  [--ssh-key ~/.ssh/id_ed25519] [--demo-email review@example.com] \
  [--apple-audiences com.kevinroan.tesseract,com.kevinroan.tesseract.dev]
```

`--dry-run` prints every local and remote command and runs nothing. Printed commands never show secrets, dry run
or not. With `--demo-email` the demo password comes from `TESSERACT_DEMO_PASSWORD` or a hidden prompt, never from
the command line (shell history, `ps`). A real run:

1. probes the host (architecture, root or sudo),
2. installs `curl`, `rsync`, `openssl` and Docker (via `get.docker.com`) when missing, and opens 22/tcp, 80/tcp,
   443/tcp and 3478/udp when `ufw` is active,
3. builds `infra/docker/account/Dockerfile` locally for the host's platform as `tesseract/account:<git sha>`
   and ships it with `docker save | ssh docker load` (skipped when the host already has that tag; a dirty
   checkout gets a `-dirty-<time>` tag and is always shipped),
4. rsyncs `infra/headscale/` to `/opt/tesseract-net` (`--remote-dir`); `.env`, `.env.*` and `backups/` on the
   host are never touched by the sync,
5. writes `.env` on the first run from `.env.example`, and on every run sets `TESSERACT_DOMAIN`, `ACME_EMAIL`,
   `ACCOUNT_IMAGE` and the demo / Apple values you passed. The secrets (`ACCOUNT_HEADSCALE_API_KEY`,
   `ACCOUNT_SIGNING_KEY`) are kept,
6. runs `./bootstrap --tls` on the host (see below),
7. installs a daily `tesseract-net-backup.timer` (`--no-backup-timer` skips it, `--backup-keep N` sets how many
   archives to keep, default 14),
8. waits for `https://account.example.com/v1/health` and `https://net.example.com/health`, and
9. prints the values to put in the apps (step 3).

Re-run the same command to upgrade: it ships the new image, syncs the files and restarts what changed.

### What bootstrap does

`infra/headscale/bootstrap` runs on the host (also usable on its own: `cp .env.example .env`, set
`TESSERACT_DOMAIN` and `ACME_EMAIL`, then `./bootstrap --tls`). It:

1. runs the preflight (`./bootstrap --check --tls` runs only this):
   - the login server is `https://` and the account URL is set; names derive from `TESSERACT_DOMAIN`,
   - with `--tls`: `ACME_EMAIL` is set and both hosts are real names (not `example.com`),
   - `ACCOUNT_DEMO_EMAIL` and `ACCOUNT_DEMO_PASSWORD` come together, password at least 10 characters,
   - both hosts resolve to this machine's public IP (`--skip-dns-check` downgrades this to a warning),
   - TCP 80/443 (with `--tls`) and UDP 3478 are free, unless the stack already holds them,
   - the account image exists (or can be built from the checkout), and `headscale configtest` passes,
2. generates `ACCOUNT_SIGNING_KEY` on the first run (Ed25519 PKCS#8 via `openssl`, base64 DER on one line in
   `.env`, mode 0600). It is **never rotated automatically**: controllers pin its public key
   (`TESSERACT_ACCOUNT_KEYS`), so a new key means every desktop must pick up the new `GET /v1/keys`,
3. starts Headscale, runs `headscale apikeys create --expiration 3650d` and writes `ACCOUNT_HEADSCALE_API_KEY`
   (skipped when one is set; `--rotate` makes a new one),
4. starts the account service and, with `--tls`, Caddy.

To revoke the Headscale API key: `docker compose exec headscale headscale apikeys list`, then
`headscale apikeys expire --prefix <prefix>`, then `./bootstrap --tls --rotate`.

### Configuration reference

All values live in `/opt/tesseract-net/.env` (see `.env.example`). Names derive from the domain the same way in
`compose.yml` and `lib.sh`; an explicit value wins.

| Variable | Default |
|---|---|
| `TESSERACT_DOMAIN` | required (or the explicit names below) |
| `ACCOUNT_SUBDOMAIN` / `NET_SUBDOMAIN` | `account` / `net` |
| `ACCOUNT_HOST` / `HEADSCALE_HOST` | `<subdomain>.<TESSERACT_DOMAIN>` |
| `ACCOUNT_PUBLIC_URL` | `https://<ACCOUNT_HOST>` (claim assertion `iss`) |
| `TESSERACT_LOGIN_SERVER` | `https://<HEADSCALE_HOST>` |
| `ACME_EMAIL` | required with `--tls` |
| `TESSERACT_NET_DOMAIN` | `tesseract.internal` |
| `ACCOUNT_APPLE_AUDIENCES` | iOS bundle id(s) accepted as Apple `aud` |
| `ACCOUNT_DEMO_EMAIL` / `ACCOUNT_DEMO_PASSWORD` | App Review account (password at least 10 characters) |
| `ACCOUNT_HEADSCALE_API_KEY` / `ACCOUNT_SIGNING_KEY` | written by `bootstrap` |
| `ACCOUNT_IMAGE` | written by `deploy` (`tesseract/account:<git sha>`) |
| `LOG_MAX_SIZE` / `LOG_MAX_FILE` | `10m` / `5` (json-file rotation for every container) |

`config.yaml` holds the rest of the Headscale settings. Compose overrides `server_url` and `dns.base_domain`
through `HEADSCALE_SERVER_URL` and `HEADSCALE_DNS_BASE_DOMAIN`, so the file does not need editing.

### Bringing your own TLS proxy

Run `./bootstrap` without `--tls`. Both containers publish only on `127.0.0.1` (Headscale `8080`, account
`7800`). Proxy `https://net.example.com` to `127.0.0.1:8080` and `https://account.example.com` to
`127.0.0.1:7800`:

- Pass `Upgrade`/`Connection` headers through and don't buffer: Tailscale's control protocol (`/ts2021`) and the
  DERP relay (`/derp`) are long-lived upgraded connections.
- Set `X-Forwarded-For` on the account host. The service rate-limits per client IP and trusts the last
  `X-Forwarded-For` entry (`ACCOUNT_TRUST_PROXY=1`). Don't expose port 7800 directly while that is on.
- Block `/api/` on the Headscale host unless you need remote admin (the bundled Caddy returns 404 for it).

## 3. Point the apps at it

`deploy` ends by printing these. Until the hosted domain is final, every build falls back to the placeholder
`DEFAULT_ACCOUNT_URL` (`https://account.tesseract.invalid`) and shows "account service not configured in this
build" instead of a network error.

| Where | Value |
|---|---|
| Mobile: EAS environment variable (all profiles) or `apps/mobile/.env` | `EXPO_PUBLIC_ACCOUNT_URL=https://account.example.com` |
| Desktop: build environment (stamped) or runtime environment | `TESSERACT_ACCOUNT_URL=https://account.example.com` |
| Built-in default for every app, once the domain is final | `DEFAULT_ACCOUNT_URL` in `packages/protocol/src/constants.ts` |

Resolution order everywhere: the desktop's saved custom server (Preferences > Advanced) > the build/env value >
`DEFAULT_ACCOUNT_URL`. After changing `EXPO_PUBLIC_ACCOUNT_URL` in EAS, make a new build or update; after changing
the protocol default, rebuild both apps.

## 4. Check it

```sh
curl -fsS https://account.example.com/v1/health          # {"ok":true}
curl -fsS https://account.example.com/v1/keys            # {"keys":[{"kid":"…","alg":"EdDSA",…}]}
curl -fsS https://net.example.com/health                 # Headscale health
ssh root@vps 'cd /opt/tesseract-net && docker compose ps && docker compose logs --tail 50 account'
ssh root@vps 'cd /opt/tesseract-net && docker compose exec headscale headscale nodes list'
```

End to end: sign up in the app, sign in to the desktop app with the same account, and the phone lists the
computer under "Your computers" and connects without a QR code (ADR 0016).

## 5. Backups and restore

State lives in the `headscale-data` and `account-data` volumes plus `.env`. Back them up together: the account
database stores each account's Headscale user id and device kinds, and `.env` holds the signing key.

```sh
cd /opt/tesseract-net
./backup                      # backups/tesseract-net-<UTC time>.tar.gz, mode 0600, keeps the newest 14
./backup --keep 30 --dir /srv/backups
systemctl list-timers tesseract-net-backup.timer   # the daily timer deploy installs
```

Each archive holds consistent `sqlite3 .backup` copies of both databases (taken by a throwaway sidecar with
`--volumes-from`, so the stack keeps running), Headscale's `noise_private.key` and `derp_server_private.key`
(without them every node has to re-register), the account data files (`signing-key.pem` if the service generated
one), `.env`, `config.yaml` and `policy.hujson`. The archive contains secrets: copy it off the host to storage
only you can read, e.g. `scp root@vps:/opt/tesseract-net/backups/tesseract-net-*.tar.gz .`.

Restore (also onto a fresh VPS after `deploy`):

```sh
scp tesseract-net-20261127T030000Z.tar.gz root@vps:/opt/tesseract-net/
ssh root@vps 'cd /opt/tesseract-net && ./restore tesseract-net-20261127T030000Z.tar.gz --tls --yes'
```

`restore` stops the stack, saves the current `.env` as `.env.pre-restore-<time>`, puts the archived `.env`,
databases and keys back (`--keep-env` keeps the current `.env`) and starts the stack again. Restoring onto a new
IP only needs the DNS records updated; nodes reconnect on their own.

## Upgrades

- Account service: re-run `deploy` from the new commit.
- Headscale is pinned (`HEADSCALE_VERSION`, default `0.29.7`). Read the changelog, run `./backup`, set the new
  version in `.env`, run `docker compose run --rm headscale configtest`, then `./bootstrap --tls`.
- Container logs rotate at `LOG_MAX_SIZE` x `LOG_MAX_FILE` per container.

## How accounts map onto Headscale

- Each account gets one Headscale user, `u-<accountId>`, created on its first device key.
- Device keys are single-use, pre-approved, expire after 1 hour and are owned by that user. They carry **no ACL
  tags**: since Headscale 0.28 a tagged node belongs to its tags instead of a user, which would take it out of
  `autogroup:self`. The account service records each key's device kind (`mobile`, `desktop`, `sandbox`,
  `server`) itself and reports it in `GET /v1/devices`.
- `policy.hujson` allows `autogroup:member -> autogroup:self:*` and nothing else, so a device reaches only
  devices of the same account. Headscale warns that `autogroup:self` compiles filters per node; watch the
  coordinator's CPU as the user count grows.
- Nodes don't expire (`node.expiry: 0`). They go away through `DELETE /v1/devices/:id` or account deletion.
- `DELETE /v1/me` deletes the account's nodes, its Headscale user, its sessions and the account row. If Headscale
  is unreachable it returns `502 tailnet_unavailable` and keeps the account so the user can retry.

## App Review demo account

App Review needs a working account and a sandbox to talk to, with no Tailscale app.

1. Pass `--demo-email` to `deploy` (password from `TESSERACT_DEMO_PASSWORD` or the prompt) (or set `ACCOUNT_DEMO_EMAIL` / `ACCOUNT_DEMO_PASSWORD` in
   `.env` and run `./bootstrap --tls`). The account service creates the account on start, or resets its password
   if the value changed. It never deletes it.
2. Give the demo account a sandbox: on a server you control, sign in to the Electron app with the demo
   credentials and choose the `tesseract-net` reachability for a sandbox (it fetches a `sandbox` device key and
   writes the claim settings), or do it by hand:

   ```sh
   TOKEN=$(curl -fsS https://account.example.com/v1/sessions -H 'content-type: application/json' \
     -d '{"email":"<demo email>","password":"<demo password>"}' | jq -r .token)
   curl -fsS https://account.example.com/v1/devices/keys -H "authorization: Bearer $TOKEN" \
     -H 'content-type: application/json' -d '{"kind":"sandbox","hostname":"demo-sandbox"}' | jq -r .authKey
   ```

   Put that key in the sandbox's `.env` as `TS_AUTHKEY` within the hour and start it in `tesseract-net` mode.
3. Sign in on a phone with the demo credentials and check the sandbox appears and connects.
4. Put the credentials in App Store Connect under App Review Information. Keep the demo sandbox running for the
   whole review.

The demo account is a normal account: it can be deleted in the app, which also deletes its Headscale user.
Restarting the account service recreates it (with no devices), so redo step 2 after a reviewer tests deletion.

## Mobile builds include the tailnet library

EAS builds run `apps/mobile/scripts/eas-build-tailnet.sh` as the `eas-build-pre-install` hook. It installs the
pinned Go toolchain (checksum-verified) when the worker's Go is older than `native/tailnet/go.mod`, installs
`gomobile` at the version in `go.mod`, and runs `native/tailnet/scripts/build-android.sh` (`tailnet.aar`) or
`build-ios.sh` (`Tailnet.xcframework`) for `EAS_BUILD_PLATFORM`, skipping when the artifact exists. Gradle and
the podspec fail a non-development EAS build (and an Android release task) when the artifact is missing instead
of shipping an app without the Tesseract Network; `TESSERACT_TAILNET_OPTIONAL=1` opts out,
`TESSERACT_TAILNET_REQUIRED=1` opts a local build in. Locally: `bun run --cwd apps/mobile build:tailnet android`.
