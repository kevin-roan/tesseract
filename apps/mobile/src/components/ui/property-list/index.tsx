import { StyleSheet, View } from "react-native";
import { CaretRightIcon, type Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ControlHeight, HitSlop, IconSize, MaxFontSizeMultiplier, type Theme } from "@/theme";

import Pressable from "../pressable";
import Text from "../text";

export type PropertyItem = {
  id: string;
  label: string;
  icon: Icon;
  value: string;
  mono?: boolean;
  onPress?: () => void;
};

export type PropertyListProps = {
  items: readonly PropertyItem[];
  accessibilityLabel?: string;
  testID?: string;
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    list: { gap: spacing.xxs },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: ControlHeight.sm },
    key: { flexDirection: "row", alignItems: "center", gap: spacing.sm, width: "32%" },
    value: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.xs },
    valueText: { flexShrink: 1 },
  });

const PropertyRow = ({ label, icon: IconComponent, value, mono, onPress, testID }: PropertyItem & { testID?: string }) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const body = (
    <>
      <View style={styles.key}>
        <IconComponent size={IconSize.xs} color={theme.colors.textTertiary} />
        <Text variant="bodySmall" color="textTertiary" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
          {label}
        </Text>
      </View>
      <View style={styles.value}>
        <Text
          variant={mono ? "code" : "bodySmall"}
          color="text"
          numberOfLines={1}
          ellipsizeMode={mono ? "head" : "tail"}
          maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
          style={styles.valueText}
        >
          {value}
        </Text>
        {onPress ? <CaretRightIcon size={IconSize.xs} color={theme.colors.textTertiary} /> : null}
      </View>
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.row} testID={testID}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value}
      accessibilityHint={label}
      haptic="selection"
      hitSlop={HitSlop.sm}
      onPress={onPress}
      style={styles.row}
      testID={testID}
    >
      {body}
    </Pressable>
  );
};

const PropertyList = ({ items, accessibilityLabel, testID }: PropertyListProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.list} accessibilityLabel={accessibilityLabel} testID={testID}>
      {items.map((item) => (
        <PropertyRow key={item.id} {...item} testID={testID ? `${testID}-${item.id}` : undefined} />
      ))}
    </View>
  );
};

export default PropertyList;
