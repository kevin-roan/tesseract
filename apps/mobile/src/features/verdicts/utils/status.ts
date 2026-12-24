import type { VerdictAction, VerdictActionState, VerdictChatStatus, VerdictState } from "@tesseract/protocol";
import {
  ChatCircleDotsIcon,
  CheckCircleIcon,
  CircleDashedIcon,
  CloudArrowDownIcon,
  CloudArrowUpIcon,
  GitCommitIcon,
  HammerIcon,
  HourglassMediumIcon,
  MinusCircleIcon,
  ProhibitIcon,
  SparkleIcon,
  TerminalWindowIcon,
  XCircleIcon,
  type Icon,
} from "phosphor-react-native";

import { buildTargetLabel } from "@/features/sandbox/utils/labels";
import type { Tone } from "@/lib/tone";

import { VERDICT_COPY } from "./content";

export type StatusMeta = { label: string; tone: Tone; icon: Icon };

const CHAT_STATUS: Record<VerdictChatStatus, StatusMeta> = {
  running: { label: "Running", tone: "info", icon: HourglassMediumIcon },
  attention: { label: "Needs you", tone: "warning", icon: ChatCircleDotsIcon },
  succeeded: { label: "Succeeded", tone: "success", icon: CheckCircleIcon },
  failed: { label: "Failed", tone: "danger", icon: XCircleIcon },
  cancelled: { label: "Cancelled", tone: "neutral", icon: ProhibitIcon },
};

const ACTION_STATE: Record<VerdictActionState, StatusMeta> = {
  pending: { label: "Waiting", tone: "neutral", icon: CircleDashedIcon },
  running: { label: "Running", tone: "info", icon: HourglassMediumIcon },
  succeeded: { label: "Done", tone: "success", icon: CheckCircleIcon },
  failed: { label: "Failed", tone: "danger", icon: XCircleIcon },
  skipped: { label: "Skipped", tone: "neutral", icon: MinusCircleIcon },
};

const VERDICT_STATE: Record<VerdictState, StatusMeta> = {
  watching: { label: "Watching", tone: "info", icon: HourglassMediumIcon },
  acting: { label: "Running follow-ups", tone: "info", icon: HammerIcon },
  done: { label: "Done", tone: "success", icon: CheckCircleIcon },
  failed: { label: "Failed", tone: "danger", icon: XCircleIcon },
  cancelled: { label: "Cancelled", tone: "neutral", icon: ProhibitIcon },
};

export const chatStatusMeta = (status: VerdictChatStatus): StatusMeta => CHAT_STATUS[status];
export const actionStateMeta = (state: VerdictActionState): StatusMeta => ACTION_STATE[state];
export const verdictStateMeta = (state: VerdictState): StatusMeta => VERDICT_STATE[state];

export const GIT_ACTIONS = {
  commit: { label: "Commit", icon: GitCommitIcon },
  push: { label: "Push", icon: CloudArrowUpIcon },
  pull: { label: "Pull", icon: CloudArrowDownIcon },
} as const;

export const ACTION_KIND_ICONS = {
  build: HammerIcon,
  command: TerminalWindowIcon,
  prompt: SparkleIcon,
} as const;

export function actionIcon(action: VerdictAction): Icon {
  return action.kind === "git" ? GIT_ACTIONS[action.action].icon : ACTION_KIND_ICONS[action.kind];
}

/** `agent` is the name of what answers a prompt, when known. */
export function actionTitle(action: VerdictAction, agent?: string): string {
  switch (action.kind) {
    case "git":
      return GIT_ACTIONS[action.action].label;
    case "build":
      return `Build ${buildTargetLabel(action.target)}`;
    case "command":
      return "Run command";
    case "prompt":
      return agent ? VERDICT_COPY.ask(agent) : VERDICT_COPY.askAgent;
  }
}

/** The action's own text: the command, the prompt or the commit message. */
export function actionSubject(action: VerdictAction): string | null {
  switch (action.kind) {
    case "git":
      return action.message ?? null;
    case "build":
      return action.profile ?? null;
    case "command":
      return action.command;
    case "prompt":
      return action.prompt;
  }
}
