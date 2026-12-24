import type { Tone } from "@/lib/tone";

import type { ComputerStatus } from "./computers";

export const COMPUTERS_COPY = {
  title: "Your computers",
  nearbyTitle: "Available on your network",
  looking: "Looking for your computers…",
  lookingHint: "Install Tesseract on your computer and sign in with the same account. It shows up here on its own.",
  waitingForNetwork: "Joining the Tesseract Network…",
  connect: "Connect",
  retry: "Try again",
  open: "Open",
  refresh: "Refresh",
} as const;

export const COMPUTER_STATUS_VIEW: Record<ComputerStatus, { label: string; tone: Tone }> = {
  saved: { label: "Connected", tone: "success" },
  claiming: { label: "Connecting…", tone: "info" },
  error: { label: "Couldn't connect", tone: "danger" },
  available: { label: "Ready to connect", tone: "neutral" },
  offline: { label: "Offline", tone: "neutral" },
};

export const CLAIM_ERRORS = {
  claimDisabled: "This computer can't pair by account yet. Sign in to Tesseract on it (or update it), or pair it manually.",
  unsupported: "Tesseract on this computer is too old to connect by account. Update it, or pair it manually.",
  wrongAccount: "This computer is signed in with a different account. Use the same account on both, or pair it manually.",
  invalid: "The computer couldn't verify this phone. Try again.",
  rateLimited: "Too many attempts. Wait a minute and try again.",
  unreachable: "Can't reach this computer. Make sure it's on and Tesseract is running.",
  timeout: "The computer took too long to answer. Try again.",
  noAddress: "This computer has no address on the Tesseract Network yet.",
  notRunning: "This phone isn't connected to the Tesseract Network yet.",
  invalidResponse: "The computer answered in an unexpected format. Update Tesseract on it.",
} as const;
