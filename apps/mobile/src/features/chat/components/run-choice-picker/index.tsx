import { StyleSheet, View } from "react-native";
import { CaretDownIcon, GaugeIcon, PlugsConnectedIcon } from "phosphor-react-native";

import Chip from "@/components/ui/chip";
import Notice from "@/components/ui/notice";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { RunChoiceState } from "../../hooks/use-run-choice";
import { COMPOSER_COPY, COMPOSER_PROVIDER_COPY } from "../../utils/content";
import ChoiceSheet from "../choice-sheet";

export type RunChoicePickerProps = {
  choice: RunChoiceState;
  disabled?: boolean;
  /** Offers the Providers settings. Turn off inside a sheet, which would stay on top of them. */
  manageable?: boolean;
  /** Off where the provider is picked elsewhere. */
  showAgent?: boolean;
  testID: string;
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    picker: { gap: spacing.md },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  });

/** Chips for the provider, model and effort something runs with, and their sheets. */
const RunChoicePicker = ({ choice, disabled = false, manageable = true, showAgent = true, testID }: RunChoicePickerProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { agent, model, effort, problem, sheet, openSheet, closeSheet } = choice;
  const manage = manageable ? choice.manage : null;

  return (
    <View style={styles.picker}>
      {problem ? (
        <Notice
          tone="warning"
          message={problem.message}
          actionLabel={COMPOSER_PROVIDER_COPY.manage}
          onAction={manage ?? undefined}
          testID={`${testID}-provider-problem`}
        />
      ) : null}
      <View style={styles.chips}>
        {showAgent ? (
          <Chip
            label={agent.label}
            icon={agent.icon}
            disabled={disabled}
            accessibilityHint={agent.sheet.title}
            onPress={() => openSheet("agent")}
            testID={`${testID}-agent-chip`}
          />
        ) : null}
        <Chip
          label={model.label}
          icon={CaretDownIcon}
          disabled={disabled}
          accessibilityHint={model.sheet.title}
          onPress={() => openSheet("model")}
          testID={`${testID}-model-chip`}
        />
        {effort ? (
          <Chip
            label={effort.label ?? COMPOSER_COPY.effort}
            icon={GaugeIcon}
            disabled={disabled}
            accessibilityHint={effort.sheet.title}
            onPress={() => openSheet("effort")}
            testID={`${testID}-effort-chip`}
          />
        ) : null}
      </View>
      <ChoiceSheet
        visible={sheet === "agent"}
        title={agent.sheet.title}
        footnote={agent.sheet.footnote}
        options={agent.options}
        selectedId={agent.id}
        onSelect={agent.select}
        onClose={closeSheet}
        action={manage ? { label: COMPOSER_PROVIDER_COPY.manage, icon: PlugsConnectedIcon, onPress: manage } : null}
        testID={`${testID}-agent-sheet`}
      />
      <ChoiceSheet
        visible={sheet === "model"}
        title={model.sheet.title}
        footnote={model.sheet.footnote}
        options={model.options}
        selectedId={model.id}
        onSelect={model.select}
        onClose={closeSheet}
        search={COMPOSER_PROVIDER_COPY.search}
        testID={`${testID}-model-sheet`}
      />
      {effort ? (
        <ChoiceSheet
          visible={sheet === "effort"}
          title={effort.sheet.title}
          footnote={effort.sheet.footnote}
          options={effort.options}
          selectedId={effort.id}
          onSelect={effort.select}
          onClose={closeSheet}
          testID={`${testID}-effort-sheet`}
        />
      ) : null}
    </View>
  );
};

export default RunChoicePicker;
