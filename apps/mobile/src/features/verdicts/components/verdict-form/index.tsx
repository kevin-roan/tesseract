import { StyleSheet, View } from "react-native";
import { PlusIcon, XIcon } from "phosphor-react-native";
import { LIMITS } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import Chip from "@/components/ui/chip";
import ForkedFrom from "@/features/chats/components/forked-from";
import IconButton from "@/components/ui/icon-button";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row, { SwitchRow } from "@/components/ui/row";
import StatusDot from "@/components/ui/status-dot";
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
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingHorizontal: spacing.xs },
  });

const VerdictForm = ({ form }: VerdictFormProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { draft, saving } = form;

  return (
    <View style={styles.form} testID="verdict-form">
      <TextField
        accessibilityLabel={VERDICT_FORM_COPY.name}
        placeholder={VERDICT_FORM_COPY.namePlaceholder}
        value={draft.name}
        onChangeText={form.setName}
        maxLength={LIMITS.maxNameLength}
        autoCapitalize="sentences"
        editable={!saving}
        testID="verdict-form-name"
      />
      <ListSection
        title={VERDICT_FORM_COPY.chats}
        count={form.chats.length || undefined}
        actionLabel={VERDICT_FORM_COPY.addChats}
        onAction={form.chats.length > 0 && !saving ? form.picker.open : undefined}
        empty={
          <Row title={VERDICT_FORM_COPY.chooseChats} icon={PlusIcon} chevron disabled={saving} onPress={form.picker.open} testID="verdict-form-choose-chats" />
        }
      >
        {form.visibleChats.map((chat) => (
          <Row
            key={chat.runId}
            title={chat.title}
            subtitle={form.sharedPlace ? undefined : (chat.place ?? undefined)}
            note={<ForkedFrom origin={chat.fork} />}
            leading={
              <StatusDot tone={chat.running ? "info" : "neutral"} live={chat.running} size="sm" label={chat.running ? VERDICT_FORM_COPY.running : undefined} />
            }
            trailing={
              <IconButton icon={XIcon} label={VERDICT_FORM_COPY.remove} compact disabled={saving} onPress={() => form.toggleChat(chat.runId)} />
            }
            testID={`verdict-form-chat-${chat.runId}`}
          />
        ))}
        {form.foldable ? (
          <Button
            label={form.chatsExpanded ? VERDICT_FORM_COPY.showFewerChats : VERDICT_FORM_COPY.showAllChats(form.chats.length)}
            variant="ghost"
            stretch
            onPress={form.toggleChatsExpanded}
            testID="verdict-form-fold-chats"
          />
        ) : null}
      </ListSection>
      <ListSection title={VERDICT_FORM_COPY.notify} variant="plain">
        <View style={styles.chips}>
          {NOTIFY_OPTIONS.map((option) => (
            <Chip
              key={option.key}
              label={option.label}
              icon={option.icon}
              iconColor={draft.notify[option.key] ? "accentStrong" : "textTertiary"}
              selected={draft.notify[option.key]}
              onPress={() => form.setNotify(option.key, !draft.notify[option.key])}
              disabled={saving}
              testID={`verdict-form-notify-${option.key}`}
            />
          ))}
        </View>
      </ListSection>
      <ListSection title={VERDICT_FORM_COPY.then} footnote={draft.actions.length > 0 ? VERDICT_FORM_COPY.thenFootnote : undefined}>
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
        {draft.actions.length > 0 ? (
          <SwitchRow
            title={VERDICT_FORM_COPY.requireSuccess}
            value={draft.requireSuccess}
            onValueChange={form.setRequireSuccess}
            disabled={saving}
            testID="verdict-form-require-success"
          />
        ) : null}
      </ListSection>
      {draft.actions.length < LIMITS.maxVerdictActions ? (
        <View style={styles.chips}>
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
      {form.incomplete ? <Notice tone="warning" message={VERDICT_FORM_COPY.incomplete} /> : null}
      <VerdictChatPicker picker={form.picker} />
    </View>
  );
};

export default VerdictForm;
