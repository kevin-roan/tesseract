import type { SandboxTailnetStatus } from "../../../shared/contracts/sandbox";

export const SANDBOX_TAILNET_LABELS = {
  title: "Sandbox on Tailscale",
  group: "Tesseract Network (Tailscale)",
  approve: "Approve sandbox",
  status: {
    starting: "Starting the sandbox's Tailscale…",
    needs_login: "Approve the sandbox: sign in with the same Tailscale account in the browser",
    needs_approval: "Approve the sandbox in the Tailscale admin console",
    error: "The sandbox's Tailscale isn't working",
  } satisfies Record<Exclude<SandboxTailnetStatus, "off" | "running">, string>,
  running: (name: string, who: string | null) => (who ? `Your phone reaches it as ${name} (${who})` : `Your phone reaches it as ${name}`),
  failed: (error: string) => `Couldn't open the login page: ${error}`,
} as const;
