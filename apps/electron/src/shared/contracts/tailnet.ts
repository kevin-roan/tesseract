import type { TailnetStatus, TailnetUser } from "@tesseract/protocol";
import type { DefineContract } from "../ipc-types";

/** Whether the host shell and host workspace join the Tesseract Network: `auto` = when Tailscale isn't running here. */
export const HOST_TAILNET_MODES = ["auto", "on", "off"] as const;
export type HostTailnetMode = (typeof HOST_TAILNET_MODES)[number];

export type HostTailnetStatus = "off" | "missing" | "starting" | "running" | "needs_login" | "error";

/**
 * Which control server the node uses: `tailscale` = Tailscale's, signed in with a Tailscale login (ADR 0017, the
 * default); `account` = the self-hosted Headscale of an explicitly configured Tesseract account (ADR 0014/0016).
 */
export type HostTailnetControl = "tailscale" | "account";

export interface HostTailnetState {
  mode: HostTailnetMode;
  /** The mode resolved against Tailscale on this computer: true when the node should run. */
  enabled: boolean;
  status: HostTailnetStatus;
  control: HostTailnetControl;
  tailscaleDetected: boolean;
  /** Node name on the Tesseract Network, `<computer>-host`. */
  hostname: string | null;
  /** `http://<hostname>.<magicDnsSuffix>:7701` and `:7702` while the node runs. */
  shellUrl: string | null;
  workspaceUrl: string | null;
  /** Tailscale's login page while the node needs a sign-in (`needs_login`). */
  authUrl: string | null;
  /** Who the node is signed in as; phones signed in with the same login pair by themselves. */
  user: TailnetUser | null;
  /** RFC 3339; the node needs a new sign-in after it. */
  keyExpiry: string | null;
  /** Where files sent to this computer with Taildrop land; null when the node doesn't receive them. */
  taildropDir: string | null;
  /** Latest Taildrop files received this session, newest first. */
  received: string[];
  node: TailnetStatus | null;
  error: string | null;
  binary: string | null;
}

/** A file in the Taildrop folder. */
export interface ReceivedFile {
  name: string;
  path: string;
  sizeBytes: number;
  receivedAt: string;
}

export type TailnetContract = DefineContract<{
  methods: {
    state(): HostTailnetState;
    setMode(mode: HostTailnetMode): HostTailnetState;
    restart(): HostTailnetState;
    /** Starts the node if needed and opens Tailscale's login page in the browser. */
    signIn(): HostTailnetState;
    /** Logs the node out of Tailscale and forgets it; it then waits for a new sign-in. */
    signOut(): HostTailnetState;
    /** Photo of the signed-in user as a `data:` URL, null when there is none or it can't be loaded. */
    avatar(): string | null;
    /** Opens the Taildrop folder in the file manager. */
    openTaildrop(): void;
    /** Files in the Taildrop folder, newest first. */
    received(): ReceivedFile[];
    /** Opens a file of the Taildrop folder in its default app. */
    openReceived(name: string): void;
  };
  events: {
    state: HostTailnetState;
  };
}>;
