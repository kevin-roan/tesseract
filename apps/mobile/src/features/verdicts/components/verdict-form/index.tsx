import { StyleSheet, View } from "react-native";
import { PlusIcon, XIcon } from "phosphor-react-native";
import { LIMITS } from "@tesseract/protocol";

import Chip from "@/components/ui/chip";
import IconButton from "@/components/ui/icon-button";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row, { SwitchRow } from "@/components/ui/row";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { VerdictFormState } from "../../hooks/use-verdict-form";
import { VERDICT_FORM_COPY } from "../../utils/content";
import { ACTION_PRESETS, NOTIFY_OPTIONS } from "../../utils/form";
import VerdictActionEditor from "../verdict-action-editor";
import VerdictChatPicker from "../verdict-chat-picker";

export type VerdictFormProps = { form: VerdictFormState };

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    form: { gap: spacing.lg },
    presets: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingHorizontal: spacing.xs },
  });

const VerdictForm = ({ form }: VerdictFormProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { draft, saving } = form;

  return (
    <View style={styles.form} testID="verdict-form">
      <TextField
        label={VERDICT_FORM_COPY.name}
        placeholder={VERDICT_FORM_COPY.namePlaceholder}
        value={draft.name}
        onChangeText={form.setName}
        maxLength={LIMITS.maxNameLength}
        autoCapitalize="sentences"
        editable={!saving}
        testID="verdict-form-name"
      />
      <ListSection title={VERDICT_FORM_COPY.chats} count={form.chats.length} empty={VERDICT_FORM_COPY.noChats}>
        {form.chats.map((chat) => (
          <Row
            key={chat.runId}
            title={chat.title}
            subtitle={chat.place ?? undefined}
            trailing={
              <IconButton icon={XIcon} label={VERDICT_FORM_COPY.remove} compact disabled={saving} onPress={() => form.toggleChat(chat.runId)} />
            }
            testID={`verdict-form-chat-${chat.runId}`}
          />
        ))}
      </ListSection>
      <View style={styles.presets}>
        <Chip label={VERDICT_FORM_COPY.chooseChats} icon={PlusIcon} disabled={saving} onPress={form.picker.open} testID="verdict-form-choose-chats" />
      </View>
      <ListSection title={VERDICT_FORM_COPY.notify}>
        {NOTIFY_OPTIONS.map((option) => (
          <SwitchRow
            key={option.key}
            title={option.label}
            value={draft.notify[option.key]}
            onValueChange={(value) => form.setNotify(option.key, value)}
            disabled={saving}
            testID={`verdict-form-notify-${option.key}`}
          />
        ))}
      </ListSection>
      <ListSection title={VERDICT_FORM_COPY.then} footnote={VERDICT_FORM_COPY.thenFootnote} empty={VERDICT_FORM_COPY.noSteps}>
        {draft.actions.map((action, index) => (
          <VerdictActionEditor
            key={action.key}
            action={action}
            index={index}
            count={draft.actions.length}
            disabled={saving}
            onChange={form.updateAction}
            onMove={form.shiftAction}
            onRemove={form.removeAction}
          />
        ))}
      </ListSection>
      {draft.actions.length < LIMITS.maxVerdictActions ? (
        <View style={styles.presets}>
          {ACTION_PRESETS.map((option) => (
            <Chip
              key={option.preset}
              label={option.label}
              icon={option.icon}
              disabled={saving}
              onPress={() => form.addAction(option.preset)}
              accessibilityHint={VERDICT_FORM_COPY.add}
              testID={`verdict-form-add-${option.preset}`}
            />
          ))}
        </View>
      ) : null}
      <ListSection>
        <SwitchRow
          title={VERDICT_FORM_COPY.requireSuccess}
          subtitle={VERDICT_FORM_COPY.requireSuccessDetail}
          value={draft.requireSuccess}
          onValueChange={form.setRequireSuccess}
          disabled={saving}
          testID="verdict-form-require-success"
        />
      </ListSection>
      {form.incomplete ? <Notice tone="warning" message={VERDICT_FORM_COPY.incomplete} /> : null}
      <VerdictChatPicker picker={form.picker} />
    </View>
  );
};

export default VerdictForm;
