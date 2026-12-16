import {
  BUILD_PROFILES,
  type AgentRunState,
  type BuildProfile,
  type BuildState,
  type BuildTarget,
  type Framework,
  type ProcessState,
  type TerminalKind,
} from "@tesseract/protocol";

import type { ChoiceOption } from "../components/choice-tabs";

import type { BuildTargetMeta, BuildTargetOption } from "../types";

const BUILD_TARGETS: Record<BuildTarget, BuildTargetMeta> = {
  "electron-linux": { label: "Linux AppImage", platform: "Electron" },
  "electron-windows": { label: "Windows installer", platform: "Electron + wine" },
  "android-apk": { label: "Android APK", platform: "Gradle" },
  web: { label: "Web bundle", platform: "Static files" },
  script: { label: "Build script", platform: "Logs only" },
};

const FRAMEWORKS: Record<Framework, string> = {
  expo: "Expo",
  "react-native": "React Native",
  electron: "Electron",
  vite: "Vite",
  next: "Next.js",
  node: "Node",
  android: "Android",
  python: "Python",
  flutter: "Flutter",
  unknown: "Project",
};

const TERMINAL_KINDS: Record<TerminalKind, string> = {
  shell: "Shell",
  claude: "Agent session",
};

const PROFILES: Record<BuildProfile, string> = {
  debug: "Debug",
  release: "Release",
};

const BUILD_VERBS: Record<BuildState, string> = {
  queued: "queued",
  running: "is building",
  succeeded: "built",
  failed: "failed to build",
  cancelled: "cancelled",
};

const RUN_VERBS: Record<AgentRunState, string> = {
  running: "is running an agent in",
  succeeded: "ran an agent in",
  failed: "had a failed run in",
  cancelled: "cancelled a run in",
};

const PROCESS_VERBS: Record<ProcessState, string> = {
  starting: "is starting",
  running: "is running",
  exited: "ran",
  failed: "ran",
  stopped: "stopped",
  orphaned: "left behind",
};

export const buildActivityAction = (build: { state: BuildState; target: BuildTarget }): string =>
  `${BUILD_VERBS[build.state]} ${BUILD_TARGETS[build.target].label} for`;
export const agentRunActivityAction = (state: AgentRunState): string => RUN_VERBS[state];
export const processActivityAction = (state: ProcessState): string => PROCESS_VERBS[state];

export const buildTargetLabel = (target: BuildTarget): string => BUILD_TARGETS[target].label;
export const buildTargetOptions = (targets: readonly BuildTarget[]): BuildTargetOption[] =>
  targets.map((target) => ({ target, ...BUILD_TARGETS[target] }));
export const frameworkLabel = (framework: string | null | undefined): string =>
  (framework ? (FRAMEWORKS[framework as Framework] ?? framework) : undefined) ?? FRAMEWORKS.unknown;
export const terminalKindLabel = (kind: TerminalKind): string => TERMINAL_KINDS[kind];
export const buildProfileLabel = (profile: BuildProfile): string => PROFILES[profile];

export const BUILD_PROFILE_OPTIONS: ChoiceOption[] = BUILD_PROFILES.map((profile) => ({
  id: profile,
  label: PROFILES[profile],
}));

export const isBuildProfile = (value: string): value is BuildProfile =>
  (BUILD_PROFILES as readonly string[]).includes(value);

/** A framework worth showing: a non-empty string other than `unknown`, from controllers that may omit it. */
export const knownFramework = (value: unknown): string | null =>
  typeof value === "string" && value.trim() && value !== "unknown" ? value : null;
