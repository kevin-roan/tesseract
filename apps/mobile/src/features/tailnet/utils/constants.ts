export const TAILNET_CONFIG_KEY = "tesseract.tailnet.config";
export const TAILNET_LOOPBACK_HOST = "127.0.0.1";
export const TAILNET_READY_TIMEOUT_MS = 15_000;
/** While something waits for the node, how often the status is read again: the native side only reports changes. */
export const TAILNET_STATUS_POLL_MS = 1_000;
export const TAILNET_STATUS_TIMEOUT_MS = 3_000;
/** Ceilings on native calls, so one that never answers cannot block every later recovery. */
export const TAILNET_STOP_TIMEOUT_MS = 12_000;
export const TAILNET_START_TIMEOUT_MS = 20_000;
export const TAILNET_LOGIN_TIMEOUT_MS = 30_000;
export const CGNAT_FIRST_OCTET = 100;
export const CGNAT_SECOND_OCTET_MIN = 64;
export const CGNAT_SECOND_OCTET_MAX = 127;

export const DEFAULT_PORTS: Record<string, number> = { http: 80, https: 443, ws: 80, wss: 443 };
/**
 * Only plain schemes are forwarded: the forward is a raw TCP pipe to a loopback port, so a TLS endpoint (`tailscale serve`,
 * `https://<host>.ts.net:8443`) cannot be reached through it. Secure URLs go out as they are, over the phone's own Tailscale.
 */
export const LOOPBACK_SCHEMES: Record<string, string> = { http: "http", ws: "ws" };
