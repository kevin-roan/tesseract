#!/usr/bin/env bats
# infra/headscale: lib.sh (env parsing, name derivation, signing key), bootstrap preflight, deploy --dry-run and
# backup rotation against stub commands, plus the compose configurations infra/tests/run renders on the host.
# The scripts run from a copy of infra/headscale, so a real .env is never read or written.

load lib/common

setup() {
  unset_tesseract_env
  unset ACCOUNT_HOST HEADSCALE_HOST ACCOUNT_PUBLIC_URL ACME_EMAIL ACCOUNT_SIGNING_KEY NET_SUBDOMAIN ACCOUNT_SUBDOMAIN
  setup_stubs
  HS="${BATS_TEST_TMPDIR}/hs"
  cp -R "${REPO}/infra/headscale" "${HS}"
  rm -f "${HS}/.env"
  RENDERED="${TESSERACT_TEST_COMPOSE_DIR:-}"
}

write_env() {
  printf '%s\n' "$@" > "${HS}/.env"
}

lib() {
  (cd "${HS}" && ENV_FILE=.env && source ./lib.sh && "$@")
}

derived() {
  (cd "${HS}" && ENV_FILE=.env && source ./lib.sh && derive_settings \
    && printf '%s|%s|%s|%s|%s\n' "${HEADSCALE_HOST}" "${ACCOUNT_HOST}" "${TESSERACT_LOGIN_SERVER}" "${ACCOUNT_PUBLIC_URL}" "${COMPOSE_PROJECT}")
}

stub_bootstrap_tools() {
  stub docker
  stub ss
  stub getent 'case "$2" in net.example.org|account.example.org) echo "203.0.113.9 STREAM $2" ;; *) exit 2 ;; esac'
  stub hostname 'echo 10.0.0.5'
  export TESSERACT_PUBLIC_IP=203.0.113.9
}

stub_deploy_tools() {
  local tool
  for tool in docker ssh rsync curl; do
    stub "${tool}" 'exit 99'
  done
  stub git 'case "$*" in *rev-parse*) echo 0123456789ab ;; esac'
}

rendered() {
  [[ -n "${RENDERED}" && -f "${RENDERED}/$1.json" ]] || skip "no rendered headscale configs (run through infra/tests/run)"
  jq -r "$2" "${RENDERED}/$1.json"
}

@test "lib: names derive from TESSERACT_DOMAIN with the account/net defaults" {
  write_env TESSERACT_DOMAIN=example.org
  run derived
  assert_success
  assert_output "net.example.org|account.example.org|https://net.example.org|https://account.example.org|tesseract-net"
}

@test "lib: custom subdomains and explicit values override the derived ones" {
  write_env TESSERACT_DOMAIN=example.org NET_SUBDOMAIN=hs ACCOUNT_SUBDOMAIN=id ACCOUNT_PUBLIC_URL=https://login.other.io
  run derived
  assert_output "hs.example.org|id.example.org|https://hs.example.org|https://login.other.io|tesseract-net"
  write_env TESSERACT_LOGIN_SERVER=https://ctl.other.io HEADSCALE_HOST=ctl.other.io TESSERACT_NET_COMPOSE_PROJECT=tn2
  run derived
  assert_output "ctl.other.io||https://ctl.other.io||tn2"
}

@test "lib: the process environment wins over .env, like docker compose" {
  write_env TESSERACT_DOMAIN=example.org
  TESSERACT_DOMAIN=other.net run derived
  assert_output --partial "net.other.net|account.other.net|"
}

@test "lib: env_set replaces one key, keeps the rest and leaves the file 0600" {
  write_env '# comment' A=1 B='"quoted value"' A=2
  chmod 644 "${HS}/.env"
  lib env_set A 3
  run cat "${HS}/.env"
  assert_line '# comment'
  assert_line 'B="quoted value"'
  assert_line A=3
  refute_line A=1
  refute_line A=2
  assert_equal "$(stat -c %a "${HS}/.env")" 600
  assert_equal "$(lib env_file_get B)" "quoted value"
  run lib env_set C $'two\nlines'
  assert_failure
}

@test "lib: the signing key is an Ed25519 PKCS#8 key, written once and never replaced" {
  command -v openssl > /dev/null || skip "openssl not installed"
  write_env TESSERACT_DOMAIN=example.org
  lib ensure_signing_key
  local key
  key="$(lib env_file_get ACCOUNT_SIGNING_KEY)"
  [[ -n "${key}" && "${key}" != *$'\n'* ]]
  run bash -c "base64 -d <<< '${key}' | openssl pkey -inform DER -noout -text"
  assert_success
  assert_output --partial "ED25519 Private-Key"
  lib ensure_signing_key
  assert_equal "$(lib env_file_get ACCOUNT_SIGNING_KEY)" "${key}"
}

@test "bootstrap --check: passes with a domain, ACME email and matching DNS" {
  stub_bootstrap_tools
  write_env TESSERACT_DOMAIN=example.org ACME_EMAIL=ops@example.org
  run "${HS}/bootstrap" --check --tls
  assert_success
  assert_output --partial "preflight ok: login server https://net.example.org, account https://account.example.org"
  run calls_of docker
  assert_line --partial "run --rm --no-deps -T headscale configtest"
  refute_line --partial " up "
  refute_line --partial "apikeys"
}

@test "bootstrap --check: --tls needs ACME_EMAIL and a real domain" {
  stub_bootstrap_tools
  write_env TESSERACT_DOMAIN=example.com
  run "${HS}/bootstrap" --check --tls
  assert_failure
  assert_output --partial "--tls needs ACME_EMAIL"
  assert_output --partial "net.example.com is a placeholder"
}

@test "bootstrap --check: the login server must be https" {
  stub_bootstrap_tools
  write_env TESSERACT_LOGIN_SERVER=http://net.example.org ACCOUNT_PUBLIC_URL=https://account.example.org
  run "${HS}/bootstrap" --check
  assert_failure
  assert_output --partial "TESSERACT_LOGIN_SERVER must be https://"
}

@test "bootstrap --check: the demo password needs 10 characters and its email" {
  stub_bootstrap_tools
  write_env TESSERACT_DOMAIN=example.org ACCOUNT_DEMO_EMAIL=review@example.org ACCOUNT_DEMO_PASSWORD=short
  run "${HS}/bootstrap" --check
  assert_failure
  assert_output --partial "at least 10 characters"
  write_env TESSERACT_DOMAIN=example.org ACCOUNT_DEMO_PASSWORD=longenough1
  run "${HS}/bootstrap" --check
  assert_failure
  assert_output --partial "set both ACCOUNT_DEMO_EMAIL and ACCOUNT_DEMO_PASSWORD"
}

@test "bootstrap --check: DNS pointing elsewhere fails unless --skip-dns-check" {
  stub_bootstrap_tools
  export TESSERACT_PUBLIC_IP=198.51.100.7
  stub hostname 'echo 10.0.0.5'
  write_env TESSERACT_DOMAIN=example.org ACME_EMAIL=ops@example.org
  run "${HS}/bootstrap" --check --tls
  assert_failure
  assert_output --partial "net.example.org resolves to 203.0.113.9, not to 198.51.100.7"
  assert_output --partial "pass --skip-dns-check"
  run "${HS}/bootstrap" --check --tls --skip-dns-check
  assert_success
  assert_output --partial "warning: DNS does not point here yet"
}

@test "bootstrap --check: busy ports fail unless the stack itself holds them" {
  stub_bootstrap_tools
  stub ss 'echo "LISTEN 0 4096 0.0.0.0:443 0.0.0.0:*"'
  write_env TESSERACT_DOMAIN=example.org ACME_EMAIL=ops@example.org
  run "${HS}/bootstrap" --check --tls
  assert_failure
  assert_output --partial "TCP port 80 is already in use"
  assert_output --partial "UDP port 3478 (STUN) is already in use"
  stub docker 'case "$*" in *"ps --status running -q"*) echo 0123abcd ;; esac'
  run "${HS}/bootstrap" --check --tls
  assert_success
}

@test "deploy --dry-run: prints every step, runs nothing remote and redacts secrets" {
  stub_deploy_tools
  TESSERACT_DEMO_PASSWORD='very secret pw' run "${REPO}/infra/headscale/deploy" --host root@vps.test \
    --domain Example.org --email ops@example.org --demo-email review@example.org --dry-run
  assert_success
  assert_equal "$(calls_of ssh)" ""
  assert_equal "$(calls_of rsync)" ""
  assert_equal "$(calls_of docker)" ""
  assert_output --partial "curl -fsSL https://get.docker.com | sh"
  assert_output --partial "ufw allow"
  assert_output --partial "+ docker build --platform linux/amd64"
  assert_output --partial "tesseract/account:0123456789ab"
  assert_output --partial "| gzip -1 | ssh root@vps.test"
  assert_output --partial "--exclude=/.env"
  assert_output --partial "env_set TESSERACT_DOMAIN example.org"
  assert_output --partial "env_set ACCOUNT_DEMO_PASSWORD \\<redacted\\>"
  assert_output --partial "./bootstrap --tls"
  assert_output --partial "systemctl enable --now tesseract-net-backup.timer"
  assert_output --partial "EXPO_PUBLIC_ACCOUNT_URL=https://account.example.org"
  assert_output --partial "TESSERACT_ACCOUNT_URL=https://account.example.org"
  assert_output --partial "packages/protocol/src/constants.ts"
  refute_output --partial "very secret pw"
}

@test "deploy: a real run sends the demo password to the host but never prints it" {
  stub_deploy_tools
  stub ssh 'case "$*" in
  *uname*) printf "x86_64\n0\nroot-ok\n" ;;
  *"bash -s"*) cat >> "$(dirname "${STUB_LOG}")/remote.log" ;;
esac'
  stub rsync
  stub curl
  TESSERACT_DEMO_PASSWORD='very secret pw' run "${REPO}/infra/headscale/deploy" --host root@vps.test \
    --domain example.org --email ops@example.org --demo-email review@example.org --no-backup-timer
  assert_success
  assert_output --partial "env_set ACCOUNT_DEMO_PASSWORD \\<redacted\\>"
  refute_output --partial "very secret pw"
  refute_output --partial "very\\ secret\\ pw"
  run cat "${BATS_TEST_TMPDIR}/remote.log"
  assert_output --partial "env_set ACCOUNT_DEMO_PASSWORD very\\ secret\\ pw"
  refute_output --partial "redacted"
  assert_equal "$(calls_of ssh | grep -c secret || true)" "0"
}

@test "deploy: validates its arguments before touching anything" {
  stub_deploy_tools
  run "${REPO}/infra/headscale/deploy" --domain example.org --email ops@example.org --dry-run
  assert_failure
  assert_output --partial "--host user@vps is required"
  run "${REPO}/infra/headscale/deploy" --host h --domain 'bad domain' --email ops@example.org --dry-run
  assert_failure
  assert_output --partial "not a domain name"
  TESSERACT_DEMO_PASSWORD=short run "${REPO}/infra/headscale/deploy" --host h --domain example.org \
    --email ops@example.org --demo-email a@b.co --dry-run
  assert_failure
  assert_output --partial "at least 10 characters"
  run "${REPO}/infra/headscale/deploy" --host h --domain example.org --email ops@example.org --demo-email a@b.co \
    --demo-password 'very secret pw' --dry-run < /dev/null
  assert_failure
  assert_output --partial "TESSERACT_DEMO_PASSWORD"
  refute_output --partial "very secret pw"
  run "${REPO}/infra/headscale/deploy" --host h --domain example.org --email ops@example.org --demo-email a@b.co \
    --dry-run < /dev/null
  assert_failure
  assert_output --partial "needs TESSERACT_DEMO_PASSWORD"
  run "${REPO}/infra/headscale/deploy" --host h --domain example.org --email ops@example.org --remote-dir 'rel/dir' --dry-run
  assert_failure
  assert_equal "$(calls)" ""
}

@test "backup: writes a 0600 archive with the config and keeps the newest N" {
  stub docker 'case "$*" in *"ps -a -q"*) echo 0123abcd ;; esac'
  write_env TESSERACT_DOMAIN=example.org ACCOUNT_SIGNING_KEY=secret
  mkdir -p "${HS}/backups"
  local stamp
  for stamp in 20250101T000000Z 20250102T000000Z 20250103T000000Z 20250104T000000Z; do
    : > "${HS}/backups/tesseract-net-${stamp}.tar.gz"
  done
  run "${HS}/backup" --keep 3
  assert_success
  run bash -c "ls '${HS}/backups' | sort"
  assert_equal "${#lines[@]}" 3
  refute_line tesseract-net-20250101T000000Z.tar.gz
  refute_line tesseract-net-20250102T000000Z.tar.gz
  local newest="${HS}/backups/${lines[2]}"
  assert_equal "$(stat -c %a "${newest}")" 600
  run tar -tzf "${newest}"
  assert_line ./config/.env
  assert_line ./config/config.yaml
  assert_line ./MANIFEST
  run calls_of docker
  assert_line --partial "run --rm --network none --volumes-from 0123abcd --volumes-from 0123abcd"
}

@test "restore: refuses without --yes when not interactive, and rejects foreign archives" {
  stub docker
  local bogus="${BATS_TEST_TMPDIR}/bogus.tar.gz"
  tar -czf "${bogus}" -C "${BATS_TEST_TMPDIR}" hs/config.yaml
  run "${HS}/restore" "${bogus}" --yes
  assert_failure
  assert_output --partial "not a tesseract-net backup"
  local good="${BATS_TEST_TMPDIR}/good"
  mkdir -p "${good}/headscale" "${good}/account" "${good}/config"
  : > "${good}/headscale/db.sqlite"
  : > "${good}/account/account.sqlite"
  : > "${good}/config/.env"
  tar -czf "${BATS_TEST_TMPDIR}/good.tar.gz" -C "${good}" .
  run "${HS}/restore" "${BATS_TEST_TMPDIR}/good.tar.gz" < /dev/null
  assert_failure
  assert_output --partial "without --yes"
  assert_equal "$(calls_of docker)" ""
}

@test "Caddyfile: the ACME email is one optional directive, never a bare email" {
  grep -q '{\$ACME_EMAIL_OPTION}' "${REPO}/infra/headscale/Caddyfile"
  run grep -E '^\s*email ' "${REPO}/infra/headscale/Caddyfile"
  assert_failure
}

@test "systemd: the backup service template carries the placeholders deploy fills in" {
  grep -qx 'WorkingDirectory=@DIR@' "${REPO}/infra/headscale/systemd/tesseract-net-backup.service"
  grep -qx 'ExecStart=@DIR@/backup --keep @KEEP@' "${REPO}/infra/headscale/systemd/tesseract-net-backup.service"
  grep -qx 'OnCalendar=daily' "${REPO}/infra/headscale/systemd/tesseract-net-backup.timer"
}

@test "compose (domain): every name derives from TESSERACT_DOMAIN" {
  assert_equal "$(rendered headscale-domain '.services.headscale.environment.HEADSCALE_SERVER_URL')" "https://net.example.org"
  assert_equal "$(rendered headscale-domain '.services.account.environment.ACCOUNT_LOGIN_SERVER')" "https://net.example.org"
  assert_equal "$(rendered headscale-domain '.services.account.environment.ACCOUNT_PUBLIC_URL')" "https://account.example.org"
  assert_equal "$(rendered headscale-domain '.services.account.environment.ACCOUNT_SIGNING_KEY')" "test-signing-key"
  assert_equal "$(rendered headscale-domain '.services.caddy.environment.HEADSCALE_HOST')" "net.example.org"
  assert_equal "$(rendered headscale-domain '.services.caddy.environment.ACCOUNT_HOST')" "account.example.org"
  assert_equal "$(rendered headscale-domain '.services.caddy.environment.ACME_EMAIL_OPTION')" "email ops@example.org"
}

@test "compose (explicit): explicit names win and an empty ACME email renders nothing" {
  assert_equal "$(rendered headscale-explicit '.services.headscale.environment.HEADSCALE_SERVER_URL')" "https://ctl.other.io"
  assert_equal "$(rendered headscale-explicit '.services.account.environment.ACCOUNT_PUBLIC_URL')" "https://id.other.io"
  assert_equal "$(rendered headscale-explicit '.services.caddy.environment.ACME_EMAIL_OPTION')" ""
}

@test "compose: every service rotates its logs and HTTP is bound to 127.0.0.1" {
  assert_equal "$(rendered headscale-domain '[.services[].logging | "\(.driver) \(.options."max-size") \(.options."max-file")"] | unique | join(",")')" "json-file 10m 5"
  assert_equal "$(rendered headscale-domain '[.services.headscale.ports[] | select(.target == 8080) | .host_ip] | join(",")')" "127.0.0.1"
  assert_equal "$(rendered headscale-domain '[.services.account.ports[].host_ip] | join(",")')" "127.0.0.1"
}
