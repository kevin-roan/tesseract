import type { HostTailnetStatus } from "../../../shared/contracts/tailnet";

export const ACCOUNT_STEP_LABELS = {
  description:
    "Sign in so your phone finds this computer and its sandbox by itself: install Tesseract on your phone and sign in with the same account. No VPN app, no server address, no QR code.",
  tailscaleDescription:
    "Sign in with Tailscale using Google, Apple, Microsoft or GitHub. Install Tesseract on your phone and sign in with the same account: it finds this computer and its sandbox by itself. No VPN app, no server address, no QR code.",
  tailscaleTitle: "Sign in with Tailscale",
  tailscaleGroupDescription: "You can skip this and pair your phone with a QR code instead.",
  phoneRow: "On your phone",
  phoneSubtitle: "Open Tesseract and tap Continue with Tailscale, with the same account",
  signInTitle: "Sign in or create an account",
  signInDescription: "You can skip this and pair your phone with a QR code instead.",
  signedInTitle: "Signed in",
  accountRow: "Tesseract account",
  notPersisted: "This computer has no keychain, so you stay signed in until Tesseract quits",
  networkRow: "Tesseract Network",
  network: {
    off: "Off for this computer (Settings › Host shell)",
    missing: "Not bundled with this build",
    starting: "Joining…",
    running: (hostname: string) => `This computer is on your network as ${hostname}`,
    needs_login: "Needs a new sign-in",
    error: "Couldn't join",
  } satisfies Record<Exclude<HostTailnetStatus, "running">, string> & { running(hostname: string): string },
  notSignedIn: "Not signed in yet: click Sign in with Tailscale",
  tailscaleNote: "Tailscale is running on this computer, so Tesseract keeps using it for this computer. The sandbox can still join the Tesseract Network.",
} as const;
