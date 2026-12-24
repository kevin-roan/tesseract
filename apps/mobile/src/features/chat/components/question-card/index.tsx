import { ScrollView, View, useWindowDimensions } from "react-native";
import type { AgentQuestion } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Text from "@/components/ui/text";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useQuestionDrafts } from "../../hooks/use-question-drafts";
import { QUESTION_COPY } from "../../utils/content";
import QuestionOption from "./option";
import createStyles from "./styles";

export type QuestionCardProps = {
  question: AgentQuestion;
  busy: boolean;
  error: string | null;
  /** `null` skips the questions. */
  onAnswer: (answers: string[][] | null) => void;
};

/** Questions Claude asked in the middle of a run; the run waits until they are answered or skipped. */
const QuestionCard = ({ question, busy, error, onAnswer }: QuestionCardProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { height } = useWindowDimensions();
  const form = useQuestionDrafts(question);
  const { item, draft, answers } = form;

  return (
    <View style={styles.card} testID="question-card">
      {form.tabs.length > 1 ? <PillTabs compact options={form.tabs} value={form.tab} onChange={form.setTab} testID="question-tabs" /> : null}
      {/* The question scrolls with its options, so with the keyboard up the answer field and the buttons still fit. */}
      <ScrollView style={[styles.scroll, { maxHeight: height / 2 }]} contentContainerStyle={styles.options} keyboardShouldPersistTaps="handled" testID="question-scroll">
        <Text variant="body" style={styles.question}>
          {item.question}
        </Text>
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
        <QuestionOption label={QUESTION_COPY.other} multiple={item.multiSelect} checked={draft.otherOpen} disabled={busy} onToggle={form.toggleOther} />
      </ScrollView>
      {draft.otherOpen ? (
        <TextField autoFocus autoCapitalize="sentences" placeholder={QUESTION_COPY.otherPlaceholder} value={draft.other} editable={!busy} onChangeText={form.setOther} testID="question-other" />
      ) : null}
      {error ? <Notice tone="danger" message={error} /> : null}
      <View style={styles.actions}>
        <Button variant="secondary" size="sm" label={QUESTION_COPY.skip} disabled={busy} onPress={() => onAnswer(null)} testID="question-skip" />
        {form.last ? (
          <Button size="sm" label={QUESTION_COPY.submit} loading={busy} disabled={!answers} onPress={() => answers && onAnswer(answers)} testID="question-submit" />
        ) : (
          <Button size="sm" label={QUESTION_COPY.next} disabled={busy || !form.answered} onPress={form.next} testID="question-next" />
        )}
      </View>
    </View>
  );
};

export default QuestionCard;
