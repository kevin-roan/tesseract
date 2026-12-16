export const MASTER_HOSTS_KEY = "masterHosts";
export const MASTER_HOST_FOLDERS_KEY = "folders";
export const MASTER_HOST_FOLDER_MAX_LENGTH = 4096;
export const MASTER_HOST_HEALTH_TIMEOUT_MS = 2_000;
export const LOOPBACK_HOSTNAMES: readonly string[] = ["127.0.0.1", "localhost", "::1", "[::1]"];
export const MASTER_HOST_CLAIM_TIMEOUT_MS = 8_000;
/** How long to wait before claiming a remote machine's host shell again after a failed try (claims are rate limited). */
export const MASTER_HOST_CLAIM_RETRY_MS = 60_000;
