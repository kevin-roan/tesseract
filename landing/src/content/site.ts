import type { IconName } from "@/components/icon";
import type { FigureName } from "@/components/iso-figure";

export const site = {
  name: "Tesseract",
  title: "Tesseract: the development machine in your pocket",
  description:
    "Tesseract runs Claude Code in a private sandbox and puts the whole machine in your pocket: agents, builds, terminals and a live display, over your own Tailscale network.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3100",
};

export type Shot = { src: string; alt: string; tone: "dark" | "light" };

export const shots = {
  inboxDark: { src: "/screens/inbox-dark.png", alt: "Tesseract inbox with finished Claude runs", tone: "dark" },
  inboxLight: { src: "/screens/inbox-light.png", alt: "Tesseract inbox in light mode", tone: "light" },
  runDark: { src: "/hero-phone.jpeg", alt: "Tesseract phone app home and Claude run", tone: "dark" },
  runLight: { src: "/phone-tasks.jpeg", alt: "Tesseract phone app tasks view", tone: "light" },
  projects: { src: "/screens/projects-dark.png", alt: "Projects with status, framework and branch", tone: "dark" },
} satisfies Record<string, Shot>;

export const nav = [
  { label: "Agents", href: "/#agents" },
  { label: "Inbox", href: "/#inbox" },
  { label: "Projects", href: "/#projects" },
  { label: "Security", href: "/#security" },
];

export const hero = {
  title: ["The development machine", "in your pocket"],
  lead: "Tesseract runs Claude Code in a private sandbox and puts the whole machine in your pocket: agents, builds, terminals and a live display.",
  primary: { label: "Download for iPhone", href: "/#download" },
  secondary: { label: "Get the Android app", href: "/#download" },
};

export const statement =
  "Tesseract is a new kind of development machine. It lives in a container on your own server, runs Claude Code around the clock and answers to your phone. Ask for a change, approve it from your Lock Screen and download the build, wherever you are.";

export type Point = { icon: IconName; figure?: FigureName; title: string; body: string };

export type Section = {
  id: string;
  index: string;
  label: string;
  title: string;
  body: string;
  points: Point[];
};

export const sections: Section[] = [
  {
    id: "agents",
    index: "1.0",
    label: "Agents",
    title: "Claude Code that keeps working when you put your phone down",
    body: "Start a run from anywhere and follow every tool call, diff and test result as it streams in. Claude works inside your sandbox, with your repos, your toolchains and your tests.",
    points: [
      { icon: "terminal", figure: "toolSteps", title: "Live tool steps", body: "Bash, edits and writes stream in as Claude makes them." },
      { icon: "sparkle", figure: "modes", title: "Plan or full access", body: "Pick a mode per run and switch models on the fly." },
      { icon: "microphone", figure: "voice", title: "Talk instead of type", body: "Voice prompts are transcribed inside your sandbox." },
    ],
  },
  {
    id: "inbox",
    index: "2.0",
    label: "Inbox",
    title: "Only the things that need you",
    body: "Permission prompts, questions and finished runs land in a single inbox. Approve with a tap, and Claude picks up where it stopped.",
    points: [
      { icon: "shield", figure: "approvals", title: "Remote approvals", body: "Allow or deny a tool call without opening a laptop." },
      { icon: "bell", figure: "pushRuns", title: "One push per run", body: "Each finished run sends exactly one notification." },
      { icon: "monitor", figure: "liveActivity", title: "Live Activities", body: "Build progress on the Lock Screen and in the Dynamic Island." },
    ],
  },
  {
    id: "projects",
    index: "3.0",
    label: "Projects",
    title: "Every project, build and port in one place",
    body: "Clone a repo, queue a build and keep dev servers running even when your phone disconnects. Finished artifacts come with a checksum and are ready to download.",
    points: [
      { icon: "package", figure: "builds", title: "Real builds", body: "Android APK and AAB, Linux AppImage, Windows installers and web." },
      { icon: "files", figure: "artifacts", title: "Verified artifacts", body: "Every artifact gets a SHA-256 and a predictable name." },
      { icon: "globe", figure: "ports", title: "Ports on your tailnet", body: "Open a running dev server straight from the app." },
    ],
  },
  {
    id: "security",
    index: "4.0",
    label: "Security",
    title: "Your machine, on your network",
    body: "The sandbox is reachable only over your Tailscale network, and every request is authenticated. The host just runs Docker. Nothing is exposed to the internet.",
    points: [
      { icon: "lock", figure: "vault", title: "Tailnet only", body: "WireGuard end to end. No public ports, no tunnels." },
      { icon: "shield", figure: "tokens", title: "Token auth", body: "Every request and socket is authenticated." },
      { icon: "desktop", figure: "container", title: "Clean host", body: "Toolchains, caches and secrets stay in the container." },
    ],
  },
];

export const agentSteps = [
  { label: "Read", detail: "src/auth/session.ts", state: "done" },
  { label: "Edit", detail: "session.ts  +12 −4", state: "done" },
  { label: "Bash", detail: "bun run test", result: "84 passed", state: "done" },
  { label: "Build", detail: "android-apk · release", result: "64%", state: "running" },
];

export const notifications = [
  { title: "Claude finished", body: "expensifo · All 84 tests pass. Release APK is building.", time: "now" },
  { title: "Needs your approval", body: "Run ./gradlew assembleRelease?", time: "2m ago" },
  { title: "Build ready", body: "expensifo-android-release-1.4.0.apk · 48.2 MB", time: "6m ago" },
];

export const buildStages = [
  { label: "Install", time: "18s", state: "done" },
  { label: "Prebuild", time: "41s", state: "done" },
  { label: "Gradle assembleRelease", time: "2m 06s", state: "running" },
  { label: "Verify & copy artifact", time: "", state: "queued" },
];

export const build = {
  id: "bld_7f3k2q9xa1",
  project: "expensifo",
  target: "android-apk · release",
  progress: 64,
  artifact: "expensifo-android-release-1.4.0.apk",
  sha: "sha256 9f2c…b41e",
};

export const topology = [
  { id: "phone", label: "Phone", detail: "Tesseract app" },
  { id: "tailnet", label: "Tailnet", detail: "WireGuard" },
  { id: "sandbox", label: "Sandbox", detail: "Claude · builds · display" },
];

export const more: Point[] = [
  { icon: "monitor", title: "Live display", body: "Watch and drive the sandbox desktop over VNC." },
  { icon: "terminal", title: "Real terminals", body: "Full PTYs that keep running after you disconnect." },
  { icon: "files", title: "Files & Taildrop", body: "Browse outputs and send them to any device." },
  { icon: "chart", title: "Usage", body: "Token trends by day, project and session." },
  { icon: "user", title: "Multiple accounts", body: "Pick the Claude account for each project." },
  { icon: "desktop", title: "Desktop companion", body: "A native Linux app for the same sandbox." },
];

export type Download = {
  id: string;
  icon: IconName;
  label: string;
  detail: string;
  action: string;
  tone: "light" | "green" | "yellow";
  href?: string;
};

export const downloads: Download[] = [
  {
    id: "ios",
    icon: "apple",
    label: "iOS",
    detail: "iPhone · iOS 18+",
    action: "Download for Apple",
    tone: "light",
    href: "https://github.com/kevin-roan/tesseract/releases/",
  },
  {
    id: "macos",
    icon: "apple",
    label: "macOS",
    detail: "Apple Silicon & Intel",
    action: "Download for Apple",
    tone: "light",
    href: "https://github.com/kevin-roan/tesseract/releases/",
  },
  {
    id: "android",
    icon: "android",
    label: "Android",
    detail: "APK · Android 10+",
    action: "Get Android APK",
    tone: "green",
    href: "https://github.com/kevin-roan/tesseract/releases/",
  },
  {
    id: "linux",
    icon: "linux",
    label: "Linux",
    detail: "AppImage & Tarball",
    action: "Download for Linux",
    tone: "yellow",
    href: "https://github.com/kevin-roan/tesseract/releases/",
  },
];

export const cta = {
  title: ["Built for shipping.", "Available today."],
  soon: "Coming soon",
};

export const footer = {
  author: {
    name: "Kevin Roan",
    href: "https://github.com/kevin-roan",
    coffeeHref: "https://buymeacoffee.com/kevinroan",
  },
  columns: [
    {
      title: "Product",
      links: [
        { label: "Agents", href: "/#agents" },
        { label: "Inbox", href: "/#inbox" },
        { label: "Projects", href: "/#projects" },
        { label: "Security", href: "/#security" },
      ],
    },
    {
      title: "Platforms",
      links: [
        { label: "iOS", href: "https://github.com/kevin-roan/tesseract/releases/" },
        { label: "macOS", href: "https://github.com/kevin-roan/tesseract/releases/" },
        { label: "Android", href: "https://github.com/kevin-roan/tesseract/releases/" },
        { label: "Linux", href: "https://github.com/kevin-roan/tesseract/releases/" },
      ],
    },
    {
      title: "Community",
      links: [
        { label: "GitHub", href: "https://github.com/kevin-roan/tesseract" },
        { label: "Releases", href: "https://github.com/kevin-roan/tesseract/releases/" },
        { label: "Kevin Roan", href: "https://github.com/kevin-roan" },
        { label: "Buy Me a Coffee", href: "https://buymeacoffee.com/kevinroan" },
      ],
    },
  ],
  legal: [
    { label: "Support", href: "/support" },
    { label: "Terms", href: "/terms" },
    { label: "Privacy", href: "/privacy" },
    { label: "Delete account", href: "/delete-account" },
  ],
  note: "Claude is a trademark of Anthropic.",
};

const repo = "https://github.com/kevin-roan/tesseract";

export const support = {
  title: "Support",
  lead: "Stuck on setup, a build or a connection? Here is where to get help. This page has no forms and collects nothing; every channel below opens in the place you choose to write.",
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL,
  channels: [
    {
      icon: "shield",
      title: "Report a bug",
      body: "Something broke or behaves unexpectedly. Open an issue with the steps to reproduce it.",
      action: "Open an issue",
      href: `${repo}/issues/new`,
    },
    {
      icon: "sparkle",
      title: "Request a feature",
      body: "Missing a toolchain, a build target or a workflow? Describe what you are trying to do.",
      action: "Suggest a feature",
      href: `${repo}/issues/new`,
    },
    {
      icon: "package",
      title: "Release notes",
      body: "Check what changed in the latest version, and whether your issue is already fixed.",
      action: "View releases",
      href: `${repo}/releases/`,
    },
  ] satisfies { icon: IconName; title: string; body: string; action: string; href: string }[],
  checklist: [
    "App version and platform (iOS, Android, macOS or Linux)",
    "Sandbox image version and host OS",
    "What you did, what you expected and what happened instead",
    "Relevant logs or screenshots, with tokens and secrets removed",
  ],
  faq: [
    {
      q: "The app can't reach my sandbox",
      a: "Make sure Tailscale is connected on both your phone and the server, and that both are on the same tailnet. The sandbox has no public address, so it is only reachable while you are on your tailnet. Then check that the container is running and that the sandbox address and token in the app are correct.",
    },
    {
      q: "I'm not getting notifications",
      a: "Allow notifications for Tesseract in your device settings, and check that Focus or Do Not Disturb isn't silencing them. Each finished run sends one notification, and approval requests also appear in the in-app inbox.",
    },
    {
      q: "A build failed",
      a: "Open the build in the Projects tab to see the full log for each stage. Most failures come from a missing toolchain or dependency inside the sandbox. If the log points at Tesseract itself, open an issue and attach it.",
    },
    {
      q: "Claude stopped in the middle of a run",
      a: "Check the inbox: the run is usually waiting for your approval or an answer. If it stopped with an error, confirm that the Claude account selected for the project is signed in and has remaining usage.",
    },
    {
      q: "Where is my code stored?",
      a: "In the sandbox container on your own server. Your repos, prompts, credentials and build artifacts stay there. This website doesn't collect them, and this support page doesn't store anything you type.",
    },
  ],
};
