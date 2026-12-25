import type { ForkOrigin } from "../../components/ForkedFrom";
import type { AgentRunMode, BuildProfile, BuildTarget, ProjectGitAction, VerdictNotify } from "@tesseract/protocol";
import type { AgentChoice } from "../agents/providers";

export type ActionPreset = "commit" | "push" | "pull" | "build" | "command" | "prompt";

/** A prompt without a `choice` uses the default provider. */
export type ActionDraft =
  | { key: string; kind: "git"; action: ProjectGitAction; message: string }
  | { key: string; kind: "build"; target: BuildTarget | null; profile: BuildProfile }
  | { key: string; kind: "command"; command: string }
  | { key: string; kind: "prompt"; prompt: string; mode: AgentRunMode; choice: AgentChoice | null };

export type NotifyKey = keyof VerdictNotify;

export interface VerdictForm {
  name: string;
  runIds: readonly string[];
  notify: VerdictNotify;
  requireSuccess: boolean;
  actions: readonly ActionDraft[];
}

export interface ChatChoice {
  id: string;
  title: string;
  /** Where a forked chat came from. */
  fork?: ForkOrigin | null;
  projectId: string | null;
  running: boolean;
  errored: boolean;
  activeAt: string | null;
}

export type ChatPickerStatus = "all" | "running" | "completed" | "errored";

export interface ChatPickerFilters {
  status: ChatPickerStatus;
  /** `ALL_PROJECTS_KEY`, `NO_PROJECT_KEY` or a project id. */
  project: string;
  query: string;
}

export interface VerdictProgress {
  total: number;
  finished: number;
  running: number;
  attention: number;
  succeeded: number;
  failed: number;
  cancelled: number;
}

export interface ChatSelection {
  ids: readonly string[];
  anchor: string | null;
}

export type FormErrors = Readonly<Record<string, string>>;
