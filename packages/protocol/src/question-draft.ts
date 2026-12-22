import type { AgentQuestion, AgentQuestionItem } from "./schemas/agent";

/** What the user has picked for one question so far; shared by the phone and the desktop. */
export type QuestionDraft = { selected: readonly string[]; otherOpen: boolean; other: string };

const EMPTY_DRAFT: QuestionDraft = { selected: [], otherOpen: false, other: "" };

export const emptyQuestionDrafts = (question: AgentQuestion): QuestionDraft[] => question.questions.map(() => EMPTY_DRAFT);

export function toggleQuestionOption(item: AgentQuestionItem, draft: QuestionDraft, label: string): QuestionDraft {
  if (!item.multiSelect) return { ...draft, selected: [label], otherOpen: false };
  const selected = draft.selected.includes(label) ? draft.selected.filter((entry) => entry !== label) : [...draft.selected, label];
  return { ...draft, selected };
}

export function toggleQuestionOther(item: AgentQuestionItem, draft: QuestionDraft): QuestionDraft {
  if (!item.multiSelect) return { ...draft, selected: [], otherOpen: true };
  return { ...draft, otherOpen: !draft.otherOpen };
}

export function questionAnswer(draft: QuestionDraft): string[] {
  const other = draft.otherOpen ? draft.other.trim() : "";
  return other ? [...draft.selected, other] : [...draft.selected];
}

/** The answers in question order, or null while one is still missing. */
export function questionAnswers(drafts: readonly QuestionDraft[]): string[][] | null {
  const answers = drafts.map(questionAnswer);
  return answers.every((answer) => answer.length > 0) ? answers : null;
}

export const questionTabLabel = (item: AgentQuestionItem, index: number): string => item.header.trim() || `${index + 1}`;
