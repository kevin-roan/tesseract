import { StyleSheet, View } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import Chip from "../pill-tabs/chip";

export type Segment<T extends string> = {
  value: T;
  label: string;
  icon?: Icon;
  /** Shown after the label when above zero. */
  count?: number;
  accessibilityHint?: string;
  disabled?: boolean;
};

export type SegmentedControlProps<T extends string> = {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  testID?: string;
};

const createStyles = ({ spacing }: Theme) => StyleSheet.create({ row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm } });

const SegmentedControl = <T extends string>({ segments, value, onChange, accessibilityLabel, testID }: SegmentedControlProps<T>) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={styles.row} testID={testID}>
      {segments.map(({ value: segment, label, icon, count = 0, accessibilityHint, disabled }) => (
        <Chip
          key={segment}
          label={label}
          icon={icon}
          count={count > 0 ? count : undefined}
          compact
          disabled={disabled}
          accessibilityHint={accessibilityHint}
          selected={segment === value}
          onPress={() => onChange(segment)}
          testID={testID ? `${testID}-${segment}` : undefined}
        />
      ))}
    </View>
  );
};

export default SegmentedControl;
