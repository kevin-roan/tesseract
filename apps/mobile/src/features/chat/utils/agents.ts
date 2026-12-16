import { AGENT_KINDS, DEFAULT_AGENT_KIND, type AgentKind } from "@tesseract/protocol";
import { SparkleIcon, TerminalWindowIcon, type Icon } from "phosphor-react-native";

import type { ComposerOption } from "./options";

export const AGENT_SHEET = {
  title: "Select agent",
  footnote: "Applies to new chats. A chat keeps the agent it started with.",
} as const;

type AgentDetails = { label: string; description: string; icon: Icon };

export const AGENT_DETAILS: Record<AgentKind, AgentDetails> = {
  claude: {
    label: "Claude",
    description: "Claude Code, with your Claude accounts.",
    icon: SparkleIcon,
  },
  opencode: {
    label: "opencode",
    description: "opencode, with the providers it is set up for.",
    icon: TerminalWindowIcon,
  },
};

export const AGENT_OPTIONS: ComposerOption[] = AGENT_KINDS.map((kind) => ({ id: kind, ...AGENT_DETAILS[kind] }));

export const DEFAULT_AGENT: AgentKind = DEFAULT_AGENT_KIND;

export function isAgentKind(value: string): value is AgentKind {
  return (AGENT_KINDS as readonly string[]).includes(value);
}
