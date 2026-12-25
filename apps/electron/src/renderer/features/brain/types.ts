import type { AgentRunBrainContext, BrainContext, BrainSource } from "@tesseract/protocol";

/** A context picked for a message. */
export type BrainPick = AgentRunBrainContext;

export interface BrainDraftPick extends BrainPick {
  /** Why the message cannot go out with it. */
  problem: string | null;
}

/** The chat a composer belongs to, as the brain sees it. */
export interface BrainChat {
  /** Null while there is no chat to summarize: cleared, or about to be forked. */
  source: BrainSource | null;
  runIds: readonly string[];
  sessionIds: readonly string[];
  projectId: string | null;
  /** Contexts its messages carried. */
  used: readonly BrainPick[];
}

export type BrainWork = "save" | "update";

export interface BrainGroup {
  projectId: string | null;
  title: string;
  contexts: BrainContext[];
}

export interface BrainForm {
  title: string;
  projectId: string | null;
  content: string;
}

export type BrainField = keyof BrainForm;

/** Unsaved changes: only the fields the user touched, so the rest follows what is saved. */
export interface BrainEdit {
  /** What was saved when the editing began. */
  base: BrainForm;
  changes: Partial<BrainForm>;
}

export type BrainEditorTab = "write" | "preview";
