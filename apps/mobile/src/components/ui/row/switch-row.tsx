import { Switch, View } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import Text from "../text";
import createStyles from "./styles";

export type SwitchRowProps = {
  title: string;
  subtitle?: string;
  icon?: Icon;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
};

const SwitchRow = ({ title, subtitle, icon: IconComponent, value, onValueChange, disabled = false, testID }: SwitchRowProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  return (
    <View style={[styles.row, disabled && styles.disabled]}>
      {IconComponent ? (
        <View style={styles.leading}>
          <IconComponent size={IconSize.md} color={theme.colors.textSecondary} />
        </View>
      ) : null}
      <View style={styles.body}>
        <Text variant="bodyStrong">{title}</Text>
        {subtitle ? (
          <Text variant="bodySmall" color="textSecondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: theme.colors.accent, false: theme.colors.backgroundSelected }}
        thumbColor={theme.colors.switchKnob}
        ios_backgroundColor={theme.colors.backgroundSelected}
        testID={testID}
      />
    </View>
  );
};

export default SwitchRow;
