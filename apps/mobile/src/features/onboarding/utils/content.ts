export type SetupStep = { id: string; title: string; message: string; command?: string };

export type SetupMode = "desktop" | "cli" | "server";

const SCAN_STEP: SetupStep = {
  id: "scan",
  title: "Scan it with this phone",
  message: "The phone must be on the same tailnet as the computer.",
};

export const SETUP_STEPS: Record<SetupMode, readonly SetupStep[]> = {
  desktop: [
    { id: "install", title: "Open Tesseract on your computer", message: "It works with the folders and Claude Code chats you already have." },
    { id: "code", title: "Show the pairing code", message: "The setup wizard shows it. Later, use the phone button at the top of the sidebar." },
    SCAN_STEP,
  ],
  cli: [
    { id: "add", title: "Open a project", message: "Run this in the project's folder. It prints the pairing code.", command: "tesseract add --qr" },
    SCAN_STEP,
  ],
  server: [
    { id: "install", title: "Set up the server", message: "Run this once on the machine.", command: "tesseract server install" },
    { id: "code", title: "Show the pairing code", message: "Prints it in the terminal.", command: "tesseract server pair" },
    SCAN_STEP,
  ],
};

export const SETUP_MODES: readonly { value: SetupMode; label: string }[] = [
  { value: "desktop", label: "Desktop app" },
  { value: "cli", label: "Command line" },
  { value: "server", label: "Server" },
];

export const DEFAULT_SETUP_MODE: SetupMode = "desktop";

export const ONBOARDING_COPY = {
  title: "Pair with your computer",
  subtitle:
    "Open the Tesseract desktop app and sign in with the same Tailscale account, or scan its pairing code. Your Claude Code chats show up here on their own.",
  signedInTitle: "Pair with your computer",
  signedInSubtitle: "Open Tesseract on your computer and sign in with the same Tailscale account. It pairs here on its own, over Tailscale.",
  continueWithTailscale: "Continue with Tailscale",
  tailscaleHint: "Sign in with Google, Apple, Microsoft or GitHub through Tailscale.",
  signIn: "Sign in with a Tesseract account",
  signUp: "Create account",
  pairManually: "Scan a pairing code",
  hideManual: "Hide pairing code",
  manualTitle: "Pair with a code",
  manualSubtitle: "Scan the code from the desktop app if your computer isn't signed in, or uses another tailnet.",
  unavailableTitle: "The Tesseract Network isn't in this build",
  noticeTitle: "Direct access",
  notice:
    "AI agents, terminals and commands run as you, on your real files, with nothing isolating them. Anyone holding the pairing code can do the same. Only pair with computers you control.",
  scan: "Scan pairing code",
  manual: "Enter details by hand",
} as const;
