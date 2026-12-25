import {
  agentRunChoice,
  BUILD_TARGETS,
  type AgentRunChoice,
  type BuildTarget,
  type CreateVerdict,
  type VerdictAction,
  type VerdictNotify,
} from "@tesseract/protocol";
import { ChatCircleDotsIcon, CheckCircleIcon, ChecksIcon, XCircleIcon, type Icon } from "phosphor-react-native";

import { buildTargetLabel } from "@/features/sandbox/utils/labels";

import { VERDICT_COPY, VERDICT_FORM_COPY } from "./content";
import { ACTION_KIND_ICONS, GIT_ACTIONS } from "./status";

export type ActionPreset = "commit" | "push" | "pull" | "build" | "command" | "prompt";

export type DraftAction = {
  key: string;
  preset: ActionPreset;
  /** Commit message, command or prompt, depending on the preset. */
  text: string;
  target: BuildTarget;
  /** What answers a prompt; null uses the default provider. */
  choice: AgentRunChoice | null;
};

export type VerdictDraft = {
  name: string;
  runIds: readonly string[];
  notify: VerdictNotify;
  requireSuccess: boolean;
  actions: readonly DraftAction[];
};

export type NotifyKey = keyof VerdictNotify;

export const DEFAULT_NOTIFY: VerdictNotify = { attention: true, failure: true, eachFinished: false, allFinished: true };

export const NOTIFY_OPTIONS: readonly { key: NotifyKey; label: string; icon: Icon }[] = [
  { key: "attention", label: VERDICT_FORM_COPY.notifyAttention, icon: ChatCircleDotsIcon },
  { key: "failure", label: VERDICT_FORM_COPY.notifyFailure, icon: XCircleIcon },
  { key: "eachFinished", label: VERDICT_FORM_COPY.notifyEach, icon: CheckCircleIcon },
  { key: "allFinished", label: VERDICT_FORM_COPY.notifyAll, icon: ChecksIcon },
];

export type PresetOption = { preset: ActionPreset; label: string; icon: Icon };

export const ACTION_PRESETS: readonly PresetOption[] = [
  { preset: "commit", ...GIT_ACTIONS.commit },
  { preset: "push", ...GIT_ACTIONS.push },
  { preset: "pull", ...GIT_ACTIONS.pull },
  { preset: "build", label: "Build", icon: ACTION_KIND_ICONS.build },
  { preset: "command", label: "Run command", icon: ACTION_KIND_ICONS.command },
  { preset: "prompt", label: VERDICT_COPY.askAgent, icon: ACTION_KIND_ICONS.prompt },
];

export const presetOption = (preset: ActionPreset): PresetOption =>
  ACTION_PRESETS.find((option) => option.preset === preset) ?? ACTION_PRESETS[0]!;

const TEXT_PLACEHOLDERS: Partial<Record<ActionPreset, string>> = {
  commit: VERDICT_FORM_COPY.commitPlaceholder,
  command: VERDICT_FORM_COPY.commandPlaceholder,
  prompt: VERDICT_FORM_COPY.promptPlaceholder,
};

/** The placeholder of the preset's text field; null when the preset has no text. */
export const presetPlaceholder = (preset: ActionPreset): string | null => TEXT_PLACEHOLDERS[preset] ?? null;

export const BUILD_TARGET_TABS = BUILD_TARGETS.map((target) => ({ value: target, label: buildTargetLabel(target) }));

export const DEFAULT_BUILD_TARGET: BuildTarget = BUILD_TARGETS[0];

export const defaultDraft = (runIds: readonly string[]): VerdictDraft => ({
  name: "",
  runIds,
  notify: DEFAULT_NOTIFY,
  requireSuccess: true,
  actions: [],
});

export const draftAction = (preset: ActionPreset, key: string): DraftAction => ({ key, preset, text: "", target: DEFAULT_BUILD_TARGET, choice: null });

/** The wire action for a draft step, or null while a required field is empty. */
export function toVerdictAction(action: DraftAction): VerdictAction | null {
  const text = action.text.trim();
  switch (action.preset) {
    case "commit":
      return text ? { kind: "git", action: "commit", message: text } : { kind: "git", action: "commit" };
    case "push":
    case "pull":
      return { kind: "git", action: action.preset };
    case "build":
      return { kind: "build", target: action.target };
    case "command":
      return text ? { kind: "command", command: text } : null;
    case "prompt":
      return text ? { kind: "prompt", prompt: text, ...agentRunChoice(action.choice ?? {}) } : null;
  }
}

export const isDraftComplete = (draft: VerdictDraft): boolean =>
  draft.runIds.length > 0 && draft.actions.every((action) => toVerdictAction(action) !== null);

export function toCreateVerdict(draft: VerdictDraft): CreateVerdict {
  const name = draft.name.trim();
  const actions = draft.actions.map(toVerdictAction).filter((action): action is VerdictAction => action !== null);
  return {
    ...(name ? { name } : {}),
    agentRunIds: [...draft.runIds],
    notify: draft.notify,
    actions,
    requireSuccess: draft.requireSuccess,
  };
}

export function moveAction<T>(items: readonly T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item!);
  return next;
}
