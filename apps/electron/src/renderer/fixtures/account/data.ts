import type { AccountDevice } from "@tesseract/protocol";
import type { AccountState } from "../../../shared/contracts/account";
import type { HostTailnetState } from "../../../shared/contracts/tailnet";

export const ACCOUNT_SCENARIOS = {
  signedOut: "account-signed-out",
} as const;

export const FIXTURE_ACCOUNT_URL = "https://account.tesseract.example";

export const SIGNED_IN: AccountState = {
  serverUrl: FIXTURE_ACCOUNT_URL,
  serverSource: "build",
  placeholder: false,
  account: { id: "acc_01", email: "dev@example.com", displayName: "Dev", provider: "password", createdAt: "2026-10-01T09:00:00.000Z" },
  expiresAt: "2026-12-08T09:00:00.000Z",
  persisted: true,
  error: null,
};

export const SIGNED_OUT: AccountState = {
  serverUrl: FIXTURE_ACCOUNT_URL,
  serverSource: "build",
  placeholder: false,
  account: null,
  expiresAt: null,
  persisted: true,
  error: null,
};

export const FIXTURE_DEVICES: AccountDevice[] = [
  { id: "1", hostname: "devbox-host", dnsName: "devbox-host.tesseract.internal.", ips: ["100.64.0.1"], kind: "desktop", online: true, lastSeen: "2026-11-08T09:00:00.000Z" },
  { id: "2", hostname: "tesseract-sandbox", dnsName: "tesseract-sandbox.tesseract.internal.", ips: ["100.64.0.2"], kind: "sandbox", online: true, lastSeen: "2026-11-08T09:00:00.000Z" },
  { id: "3", hostname: "iphone", dnsName: "iphone.tesseract.internal.", ips: ["100.64.0.3"], kind: "mobile", online: false, lastSeen: "2026-11-07T18:30:00.000Z" },
];

export const FIXTURE_TAILNET_USER = { loginName: "dev@example.com", displayName: "Dev" };
export const FIXTURE_AUTH_URL = "https://login.tailscale.com/a/fixture";

export const TAILNET_RUNNING: HostTailnetState = {
  mode: "auto",
  enabled: true,
  status: "running",
  control: "tailscale",
  tailscaleDetected: false,
  hostname: "devbox-host",
  shellUrl: "http://devbox-host.tail1234.ts.net:7701",
  workspaceUrl: "http://devbox-host.tail1234.ts.net:7702",
  authUrl: null,
  user: FIXTURE_TAILNET_USER,
  keyExpiry: "2027-05-30T09:00:00.000Z",
  taildropDir: "/home/dev/Downloads/Tesseract",
  received: [],
  node: {
    state: "running",
    hostName: "devbox-host",
    dnsName: "devbox-host.tail1234.ts.net.",
    ips: ["100.64.0.1"],
    magicDnsSuffix: "tail1234.ts.net",
    loginServer: "https://controlplane.tailscale.com",
    error: null,
    peers: [],
    selfUser: FIXTURE_TAILNET_USER,
  },
  error: null,
  binary: "/opt/Tesseract/resources/bin/tesseract-tailnet",
};

/** Waiting for Sign in with Tailscale. */
export const TAILNET_NEEDS_LOGIN: HostTailnetState = {
  ...TAILNET_RUNNING,
  status: "needs_login",
  shellUrl: null,
  workspaceUrl: null,
  authUrl: FIXTURE_AUTH_URL,
  user: null,
  keyExpiry: null,
  node: { ...TAILNET_RUNNING.node!, state: "needs_login", dnsName: null, ips: [], magicDnsSuffix: null, selfUser: null, authUrl: FIXTURE_AUTH_URL },
};
