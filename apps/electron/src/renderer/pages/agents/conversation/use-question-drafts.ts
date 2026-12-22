import { emptyQuestionDrafts, questionAnswers, questionTabLabel, toggleQuestionOption, toggleQuestionOther, type AgentQuestion, type QuestionDraft } from "@tesseract/protocol";
import { useMemo, useState } from "react";

export function useQuestionDrafts(question: AgentQuestion) {
  const [drafts, setDrafts] = useState(() => emptyQuestionDrafts(question));
  const [index, setIndex] = useState(0);
  const item = question.questions[index]!;
  const draft = drafts[index]!;
  const last = index === question.questions.length - 1;
  const update = (next: QuestionDraft) => setDrafts((current) => current.map((entry, position) => (position === index ? next : entry)));
  const tabs = useMemo(() => question.questions.map((entry, position) => ({ id: String(position), label: questionTabLabel(entry, position) })), [question]);

  return {
    item,
    draft,
    tabs,
    tab: String(index),
    setTab: (id: string) => setIndex(Number(id)),
    last,
    next: () => setIndex((current) => Math.min(current + 1, question.questions.length - 1)),
    answered: questionAnswers([draft]) !== null,
    answers: questionAnswers(drafts),
    toggle: (label: string) => update(toggleQuestionOption(item, draft, label)),
    toggleOther: () => update(toggleQuestionOther(item, draft)),
    setOther: (other: string) => update({ ...draft, other }),
  };
}
