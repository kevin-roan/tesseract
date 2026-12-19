import type { AgentRun } from "@tesseract/protocol";

export const TIMELINE_EVENT_KINDS = ["text", "thinking", "tool_use", "tool_result", "system"] as const;

export const TEXT_JOINER = "\n\n";

export const RUN_SUMMARY = /^Run (finished|failed|cancelled)\b/;

export const NO_NAMES: Readonly<Record<string, string>> = {};
export const NO_RUNS: readonly AgentRun[] = [];

export const STEP_GLYPH_SIZE = 14;
export const STEP_SPINNER_SIZE = 12;
