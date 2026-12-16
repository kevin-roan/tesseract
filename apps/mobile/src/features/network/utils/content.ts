import type { Tone } from "@/lib/tone";

import type { SignInPhase } from "./view";

export const TAILSCALE_COPY = {
  continue: "Continue with Tailscale",
  openSignIn: "Open the sign-in page",
  retry: "Try again",
  title: "Sign in with Tailscale",
  explainer:
    "Use Google, Apple, Microsoft or GitHub. Sign in with the same account in Tesseract on your computer, and this phone finds it on its own. No Tailscale app needed.",
  signedInAs: (login: string) => `Signed in as ${login}`,
  signOut: "Sign out",
  signedOutSubtitle: "Sign in with Tailscale to reach your computers",
} as const;

export const SIGN_IN_PHASE_VIEW: Record<SignInPhase, { label: string; message: string; tone: Tone }> = {
  unavailable: {
    label: "Not in this build",
    message: "This build can't join the Tesseract Network. Install the App Store or TestFlight build, or pair a computer manually.",
    tone: "warning",
  },
  signed_out: { label: "Signed out", message: TAILSCALE_COPY.explainer, tone: "neutral" },
  starting: { label: "Connecting…", message: "Joining the Tesseract Network…", tone: "info" },
  needs_login: {
    label: "Waiting for sign-in",
    message: "Finish signing in on the Tailscale page. If your sign-in expired, sign in again with the same account.",
    tone: "warning",
  },
  running: { label: "Connected", message: "This phone is on your Tesseract Network.", tone: "success" },
  error: { label: "Couldn't connect", message: "The Tesseract Network couldn't start.", tone: "danger" },
};

export const NETWORK_COPY = {
  screenTitle: "Tesseract Network",
  screenSubtitle: "Your devices, signed in with Tailscale",
  entryTitle: "Tesseract Network",
  statusTitle: "Network",
  accountLabel: "Account",
  keyExpiryLabel: "Sign-in expires",
  receivedFiles: "Received files",
  receivedFilesSubtitle: "Files sent to this phone with Taildrop",
} as const;

export const NETWORK_CONFIRM = {
  signOut: {
    title: "Sign out of Tailscale?",
    message: "This phone leaves your Tesseract Network and forgets the computers it connected through it.",
    confirmLabel: "Sign out",
    destructive: true,
  },
} as const;

export const NETWORK_ROUTE = "/settings/network";
export const RECEIVED_FILES_ROUTE = "/settings/received-files";
