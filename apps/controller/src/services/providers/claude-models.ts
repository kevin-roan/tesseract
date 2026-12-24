import { CLAUDE_EFFORTS } from "@tesseract/protocol";
import type { CliModel } from "./types";

const ALL = CLAUDE_EFFORTS;
const NO_XHIGH = ["low", "medium", "high", "max"];

const model = (id: string, label: string, efforts: readonly string[]): CliModel => ({ id, label, efforts: [...efforts] });

/**
 * What Claude Code takes for `--model`; it has no command that lists them. The aliases follow each family's newest model,
 * the full names stay on theirs. Retired models are left out: Claude Code would run another one in their place.
 */
export const CLAUDE_MODELS: readonly CliModel[] = [
  model("opus", "Opus (latest)", ALL),
  model("sonnet", "Sonnet (latest)", ALL),
  model("haiku", "Haiku (latest)", ALL),
  model("fable", "Fable (latest)", ALL),
  model("claude-opus-5-6", "Opus 5.6", ALL),
  model("claude-opus-5-5", "Opus 5.5", ALL),
  model("claude-opus-5", "Opus 5", ALL),
  model("claude-opus-4-8", "Opus 4.8", ALL),
  model("claude-opus-4-7", "Opus 4.7", ALL),
  model("claude-opus-4-6", "Opus 4.6", NO_XHIGH),
  model("claude-opus-4-5", "Opus 4.5 (until Jan 22, 2027)", ["low", "medium", "high"]),
  model("claude-sonnet-5-6", "Sonnet 5.6", ALL),
  model("claude-sonnet-5-5", "Sonnet 5.5", ALL),
  model("claude-sonnet-5", "Sonnet 5", ALL),
  model("claude-sonnet-4-6", "Sonnet 4.6", NO_XHIGH),
  model("claude-haiku-5-5", "Haiku 5.5", ALL),
  model("claude-haiku-4-5", "Haiku 4.5", []),
  model("claude-fable-5-2", "Fable 5.2", ALL),
  model("claude-fable-5-1", "Fable 5.1", ALL),
  model("claude-fable-5", "Fable 5", ALL),
];
