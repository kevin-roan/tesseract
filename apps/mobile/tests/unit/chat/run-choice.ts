import type { RunChoiceState } from "@/features/chat/hooks/use-run-choice";
import { AGENT_DETAILS, RUN_CHOICE_SHEET } from "@/features/chat/utils/agents";

export const runChoiceState = (): RunChoiceState => ({
  agent: { ...AGENT_DETAILS.claude, id: "claude", kind: "claude", options: [], sheet: RUN_CHOICE_SHEET, fixed: false, select: jest.fn() },
  model: { id: "default", label: "Default model", options: [], sheet: { title: "Model", footnote: "" }, value: null, select: jest.fn() },
  effort: null,
  request: { agent: "claude" },
  chosen: null,
  problem: null,
  waiting: false,
  manage: null,
  sheet: null,
  openSheet: jest.fn(),
  closeSheet: jest.fn(),
});
