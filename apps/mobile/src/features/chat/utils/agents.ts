import { DEFAULT_AGENT_KIND, PROVIDER_DRIVERS, type AgentKind } from "@tesseract/protocol";
import type { Icon } from "phosphor-react-native";

import { imageIcon } from "@/components/ui/image-icon";
import { strokeIcon } from "@/components/ui/stroke-icon";

export const AGENT_SHEET = {
  title: "Select agent",
  footnote: "Applies to new chats. A chat keeps the agent it started with.",
} as const;

export const RUN_CHOICE_SHEET = {
  title: "Select agent",
  footnote: "Used the next time this starts.",
} as const;

type AgentDetails = { label: string; description: string; icon: Icon };

export const AGENT_DETAILS: Record<AgentKind, AgentDetails> = {
  claude: {
    label: PROVIDER_DRIVERS.claude.label,
    description: "Claude Code, with your Claude accounts.",
    icon: imageIcon(require("@/assets/images/agents/claude.png"), { name: "claude" }),
  },
  codex: {
    label: PROVIDER_DRIVERS.codex.label,
    description: "OpenAI's Codex CLI.",
    icon: strokeIcon("codex", ["M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z", "M8.5 9.25 11 12l-2.5 2.75", "M12.75 14.75h3"]),
  },
  opencode: {
    label: PROVIDER_DRIVERS.opencode.label,
    description: "OpenCode, with the model providers it is set up for.",
    icon: imageIcon(require("@/assets/images/agents/opencode.png"), { name: "opencode", tinted: true }),
  },
  antigravity: {
    label: PROVIDER_DRIVERS.antigravity.label,
    description: "Google's Antigravity CLI.",
    icon: strokeIcon("antigravity", ["M3.5 20C8 20 8.5 4 12 4s4 16 8.5 16", "M8.5 15.5c2-1.75 5-1.75 7 0"]),
  },
  cursor: {
    label: PROVIDER_DRIVERS.cursor.label,
    description: "Cursor's agent CLI.",
    icon: strokeIcon("cursor", ["M12 2.75 20 7.4v9.2l-8 4.65-8-4.65V7.4Z", "M4 7.4h16l-8 13.85V12L4 7.4"]),
  },
};

export const DEFAULT_AGENT: AgentKind = DEFAULT_AGENT_KIND;
