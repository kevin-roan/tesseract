# shellcheck shell=bash
# Sourced by bootstrap, backup and restore (and by deploy on the remote side). Reads .env without executing it
# and derives the public names from TESSERACT_DOMAIN the same way compose.yml does.
# Callers set ENV_FILE (default: .env in the current directory).

# shellcheck disable=SC2034 # used by the scripts that source this file
readonly DEFAULT_ACCOUNT_SUBDOMAIN=account
readonly DEFAULT_NET_SUBDOMAIN=net
readonly DEFAULT_COMPOSE_PROJECT=tesseract-net
readonly DEMO_PASSWORD_MIN_LENGTH=10
readonly BACKUP_TOOLS_IMAGE=tesseract/net-backup:sqlite

log() {
  printf '%s: %s\n' "${LOG_PREFIX:-tesseract-net}" "$*" >&2
}

die() {
  log "$*"
  exit 1
}

# Prints the last KEY=value of the env file, without surrounding quotes. Empty when absent.
env_file_get() {
  local key=$1 file=${ENV_FILE:-.env} raw
  [[ -f "${file}" ]] || return 0
  raw="$(sed -n "s/^${key}=//p" "${file}" | tail -n 1)"
  raw="${raw%$'\r'}"
  if [[ "${raw}" =~ ^\"(.*)\"$ || "${raw}" =~ ^\'(.*)\'$ ]]; then
    raw="${BASH_REMATCH[1]}"
  fi
  printf '%s' "${raw}"
}

# Like docker compose: a non-empty variable in the process environment wins over the env file.
env_get() {
  local key=$1
  if [[ -n "${!key:-}" ]]; then
    printf '%s' "${!key}"
  else
    env_file_get "${key}"
  fi
}

# Replaces (or appends) KEY=value in the env file, keeping every other line and mode 0600.
env_set() {
  local key=$1 value=$2 file=${ENV_FILE:-.env} tmp
  [[ "${value}" != *$'\n'* ]] || die "${key}: multi-line values are not supported in ${file}"
  tmp="$(mktemp "${file}.XXXXXX")"
  if [[ -f "${file}" ]]; then
    grep -v "^${key}=" "${file}" > "${tmp}" || true
  fi
  printf '%s=%s\n' "${key}" "${value}" >> "${tmp}"
  chmod 600 "${tmp}"
  mv -f "${tmp}" "${file}"
}

env_unset() {
  local key=$1 file=${ENV_FILE:-.env} tmp
  [[ -f "${file}" ]] || return 0
  tmp="$(mktemp "${file}.XXXXXX")"
  grep -v "^${key}=" "${file}" > "${tmp}" || true
  chmod 600 "${tmp}"
  mv -f "${tmp}" "${file}"
}

# Sets HEADSCALE_HOST, ACCOUNT_HOST, TESSERACT_LOGIN_SERVER and ACCOUNT_PUBLIC_URL (explicit values win), plus
# TESSERACT_DOMAIN and COMPOSE_PROJECT.
derive_settings() {
  local account_sub net_sub
  TESSERACT_DOMAIN="$(env_get TESSERACT_DOMAIN)"
  account_sub="$(env_get ACCOUNT_SUBDOMAIN)"
  net_sub="$(env_get NET_SUBDOMAIN)"
  account_sub="${account_sub:-${DEFAULT_ACCOUNT_SUBDOMAIN}}"
  net_sub="${net_sub:-${DEFAULT_NET_SUBDOMAIN}}"

  HEADSCALE_HOST="$(env_get HEADSCALE_HOST)"
  ACCOUNT_HOST="$(env_get ACCOUNT_HOST)"
  if [[ -n "${TESSERACT_DOMAIN}" ]]; then
    HEADSCALE_HOST="${HEADSCALE_HOST:-${net_sub}.${TESSERACT_DOMAIN}}"
    ACCOUNT_HOST="${ACCOUNT_HOST:-${account_sub}.${TESSERACT_DOMAIN}}"
  fi

  TESSERACT_LOGIN_SERVER="$(env_get TESSERACT_LOGIN_SERVER)"
  ACCOUNT_PUBLIC_URL="$(env_get ACCOUNT_PUBLIC_URL)"
  if [[ -z "${TESSERACT_LOGIN_SERVER}" && -n "${HEADSCALE_HOST}" ]]; then
    TESSERACT_LOGIN_SERVER="https://${HEADSCALE_HOST}"
  fi
  if [[ -z "${ACCOUNT_PUBLIC_URL}" && -n "${ACCOUNT_HOST}" ]]; then
    ACCOUNT_PUBLIC_URL="https://${ACCOUNT_HOST}"
  fi

  COMPOSE_PROJECT="$(env_get TESSERACT_NET_COMPOSE_PROJECT)"
  COMPOSE_PROJECT="${COMPOSE_PROJECT:-${DEFAULT_COMPOSE_PROJECT}}"
}

# Prints a new Ed25519 private key as single-line base64 PKCS#8 DER (the body of the PEM openssl writes).
generate_signing_key() {
  command -v openssl > /dev/null 2>&1 || die "openssl is required to generate ACCOUNT_SIGNING_KEY (apt-get install openssl)"
  openssl genpkey -algorithm ed25519 -outform PEM | sed '/^-----/d' | tr -d '\n\r'
}

# Writes ACCOUNT_SIGNING_KEY to the env file when it has none. Never replaces an existing key: rotating it
# invalidates every controller that pinned the old public key (TESSERACT_ACCOUNT_KEYS).
ensure_signing_key() {
  local key
  if [[ -n "$(env_file_get ACCOUNT_SIGNING_KEY)" ]]; then
    return 0
  fi
  key="$(generate_signing_key)"
  [[ -n "${key}" ]] || die "openssl did not produce a signing key"
  env_set ACCOUNT_SIGNING_KEY "${key}"
  log "wrote a new ACCOUNT_SIGNING_KEY (Ed25519) to ${ENV_FILE:-.env}; back it up, it is never rotated automatically"
}

# Builds the sqlite3 sidecar image that backup and restore run with --volumes-from (network the first time only).
ensure_tools_image() {
  docker image inspect "${BACKUP_TOOLS_IMAGE}" > /dev/null 2>&1 && return 0
  log "building ${BACKUP_TOOLS_IMAGE}"
  docker build -q -t "${BACKUP_TOOLS_IMAGE}" - > /dev/null << 'EOF'
FROM docker.io/library/alpine:3.22
RUN apk add --no-cache sqlite tar
EOF
}
