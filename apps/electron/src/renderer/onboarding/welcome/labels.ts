import { ONBOARDING_LABELS } from "../labels";

export const WELCOME_LABELS = {
  title: ONBOARDING_LABELS.titles.welcome,
  description:
    "Tesseract runs Claude Code and your builds on this computer and lets you follow them from your phone.",
  getStarted: ONBOARDING_LABELS.buttons.getStarted,
  connectExisting: "Connect to an existing Tesseract",
  isolationTitle: "No isolation",
  isolation:
    "Claude, commands and terminals work directly on your files with your user's permissions. Nothing isolates them, and a paired phone gets the same access. Add a sandbox if you want Claude kept apart from this computer.",
  isolationHost:
    "Claude, commands and terminals work directly on your files with your user's permissions. A paired phone gets the same access, only over Tailscale.",
  sandboxGroup: "Optional",
  sandboxTitle: "Add a sandbox",
  sandboxSubtitle: "Runs Claude in a Docker container instead. Needs Docker and a long first image build; you can also do this later in Settings › Sandbox.",
  sandboxAction: "Set up",
  whatHappens: "What happens",
  requirements: "Requirements",
  rows: {
    direct: { title: "This computer", subtitle: "Your Claude Code chats and projects show up by themselves; nothing is copied or synced" },
    account: { title: "Sign in with Tailscale", subtitle: "Recommended: sign in so your phone finds this computer by itself" },
    docker: { title: "Docker", subtitle: "Checks Docker, or helps you install and start it" },
    claude: { title: "Claude Code", subtitle: "Uses the Claude Code login of this computer" },
    sandbox: { title: "Sandbox", subtitle: "Builds the sandbox image with the tools you pick" },
    android: {
      title: "Android emulator",
      subtitle: "Optional: downloads an emulator and a system image, like Android Studio",
    },
    phone: { title: "Phone", subtitle: "Optional: sign in on the phone with the same Tailscale account, or pair it manually with a QR code" },
  },
  checks: {
    disk: "Disk space",
    memory: "Memory",
    processor: "Processor",
    checking: "Checking…",
    unknown: "Couldn't read this computer's details",
    diskFree: (free: string, path: string) => `${free} free in ${path}`,
    diskUnknown: (path: string) => `Free space in ${path} is unknown`,
    diskLow: "About 40 GB is recommended (image, build cache, Android system image)",
    memoryValue: (gb: string) => `${gb} GB`,
    memoryLow: "The sandbox uses up to 8 GB; 16 GB or more is comfortable",
    processorValue: (cpus: number, arch: string) => `${cpus} cores · ${arch}`,
    processorNoEmulator: "The Android emulator isn't available for this processor",
  },
} as const;

export const REMOTE_LABELS = {
  title: "Connect to an existing Tesseract",
  context: "Sandbox",
  subtitle:
    "Use a Tesseract sandbox that runs on another computer, without Docker on this one. Run tesseract server pair on that computer and paste the tesseract:// link, or enter its URL and token.",
  address: "Pairing link or URL",
  addressPlaceholder: "tesseract://pair?… or https://tesseract.your-tailnet.ts.net",
  token: "Token",
  tokenHint: "Not needed with a pairing link",
  connect: "Connect",
  cancel: "Cancel",
  addressMissing: "Paste a pairing link or enter a URL",
  invalidUrl: "Enter a link that starts with tesseract://, http:// or https://",
  invalidLink: (error: string) => `That pairing link doesn't work: ${error}`,
  tokenMissing: "Enter the API token, or paste the pairing link instead",
} as const;
