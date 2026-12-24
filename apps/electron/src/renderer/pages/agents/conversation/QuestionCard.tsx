import type { AgentQuestion } from "@tesseract/protocol";
import { ActionButton } from "../../../components/ActionButton";
import { PillTabs } from "../../../components/PillTabs";
import { Text } from "../../../components/Text";
import { TextField } from "../../../components/TextField";
import { QUESTION_LABELS as L } from "../../../features/agents/labels";
import { QuestionOption } from "./QuestionOption";
import { useQuestionDrafts } from "./use-question-drafts";
import styles from "./QuestionCard.module.css";

export interface QuestionCardProps {
  question: AgentQuestion;
  agentName: string;
  busy: boolean;
  /** `null` skips the questions. */
  onAnswer(answers: string[][] | null): void;
}

/** Questions the agent asked in the middle of a run; the run waits until they are answered or skipped. */
export function QuestionCard({ question, agentName, busy, onAnswer }: QuestionCardProps) {
  const form = useQuestionDrafts(question);
  const { item, draft } = form;
  const advance = () => {
    if (busy || !form.answered) return;
    if (!form.last) form.next();
    else if (form.answers) onAnswer(form.answers);
  };
  return (
    <section className={styles.card} aria-label={L.title(agentName)}>
      {form.tabs.length > 1 ? <PillTabs tabs={form.tabs} selected={form.tab} onChange={form.setTab} label={L.tabs} /> : null}
      <Text variant="body" wrap>
        {item.question}
      </Text>
      <div className={styles.options} role={item.multiSelect ? "group" : "radiogroup"} aria-label={item.question}>
        {item.options.map((option) => (
          <QuestionOption
            key={option.label}
            label={option.label}
            description={option.description}
            multiple={item.multiSelect}
            checked={draft.selected.includes(option.label)}
            disabled={busy}
            onToggle={() => form.toggle(option.label)}
          />
        ))}
        <QuestionOption label={L.other} multiple={item.multiSelect} checked={draft.otherOpen} disabled={busy} onToggle={form.toggleOther} />
        {draft.otherOpen ? (
          <TextField autoFocus aria-label={L.other} placeholder={L.otherPlaceholder} value={draft.other} disabled={busy} onChange={form.setOther} onSubmit={advance} />
        ) : null}
      </div>
      <div className={styles.actions}>
        <ActionButton variant="flat" size="sm" label={L.skip} disabled={busy} onClick={() => onAnswer(null)} />
        {form.last ? (
          <ActionButton variant="primary" size="sm" label={L.submit} busy={busy} disabled={busy || form.answers === null} onClick={advance} />
        ) : (
          <ActionButton variant="primary" size="sm" label={L.next} disabled={busy || !form.answered} onClick={advance} />
        )}
      </div>
    </section>
  );
}
