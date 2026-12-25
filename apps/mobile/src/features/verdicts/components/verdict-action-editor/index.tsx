import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { ArrowDownIcon, ArrowUpIcon, XIcon } from "phosphor-react-native";
import { LIMITS, type BuildTarget } from "@tesseract/protocol";

import IconButton from "@/components/ui/icon-button";
import PillTabs from "@/components/ui/pill-tabs";
import Text from "@/components/ui/text";
import TextField from "@/components/ui/text-field";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize, type Theme } from "@/theme";

import { VERDICT_FORM_COPY } from "../../utils/content";
import { BUILD_TARGET_TABS, presetOption, presetPlaceholder, type DraftAction } from "../../utils/form";
import VerdictAgentPicker from "../verdict-agent-picker";

export type VerdictActionEditorProps = {
  action: DraftAction;
  index: number;
  count: number;
  disabled?: boolean;
  onChange: (key: string, change: Partial<Omit<DraftAction, "key" | "preset">>) => void;
  onMove: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    editor: { padding: spacing.md, gap: spacing.sm },
    head: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    title: { flex: 1 },
  });

const VerdictActionEditor = ({ action, index, count, disabled = false, onChange, onMove, onRemove }: VerdictActionEditorProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { colors } = useAppTheme();
  const preset = presetOption(action.preset);
  const placeholder = presetPlaceholder(action.preset);
  const PresetIcon = preset.icon;
  const testID = `verdict-step-${index}`;

  return (
    <View style={styles.editor} testID={testID}>
      <View style={styles.head}>
        <PresetIcon size={IconSize.md} color={colors.textSecondary} />
        <Text variant="bodyStrong" style={styles.title}>{`${index + 1}. ${preset.label}`}</Text>
        {count > 1 ? (
          <>
            <IconButton icon={ArrowUpIcon} label={VERDICT_FORM_COPY.moveUp} compact disabled={disabled || index === 0} onPress={() => onMove(action.key, -1)} />
            <IconButton icon={ArrowDownIcon} label={VERDICT_FORM_COPY.moveDown} compact disabled={disabled || index === count - 1} onPress={() => onMove(action.key, 1)} />
          </>
        ) : null}
        <IconButton icon={XIcon} label={VERDICT_FORM_COPY.remove} compact disabled={disabled} onPress={() => onRemove(action.key)} testID={`${testID}-remove`} />
      </View>
      {placeholder ? (
        <TextField
          value={action.text}
          onChangeText={(text) => onChange(action.key, { text })}
          placeholder={placeholder}
          mono={action.preset === "command"}
          multiline={action.preset === "prompt"}
          autoCapitalize={action.preset === "command" ? "none" : "sentences"}
          autoCorrect={action.preset !== "command"}
          maxLength={action.preset === "command" ? LIMITS.maxCommandLength : undefined}
          editable={!disabled}
          testID={`${testID}-text`}
        />
      ) : null}
      {action.preset === "prompt" ? (
        <VerdictAgentPicker value={action.choice} disabled={disabled} onChange={(choice) => onChange(action.key, { choice })} testID={testID} />
      ) : null}
      {action.preset === "build" ? (
        <PillTabs<BuildTarget> options={BUILD_TARGET_TABS} value={action.target} onChange={(target) => onChange(action.key, { target })} />
      ) : null}
    </View>
  );
};

export default memo(VerdictActionEditor);
