import { StyleSheet, View } from "react-native";
import { GavelIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { SELECTION_COPY } from "../../utils/content";

export type SelectionBarProps = {
  count: number;
  onConfirm: () => void;
  onCancel: () => void;
  testID?: string;
};

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    bar: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      padding: spacing.sm,
      paddingLeft: spacing.base,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
    },
    count: { flex: 1 },
  });

const SelectionBar = ({ count, onConfirm, onCancel, testID = "selection-bar" }: SelectionBarProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.bar} testID={testID}>
      <Text variant="bodyStrong" style={styles.count} tabular accessibilityLiveRegion="polite">
        {SELECTION_COPY.selected(count)}
      </Text>
      <Button label={SELECTION_COPY.cancel} variant="ghost" size="sm" onPress={onCancel} testID={`${testID}-cancel`} />
      <Button
        label={SELECTION_COPY.verdict}
        icon={GavelIcon}
        size="sm"
        disabled={count === 0}
        onPress={onConfirm}
        testID={`${testID}-verdict`}
      />
    </View>
  );
};

export default SelectionBar;
