import { useState } from "react";
import { StyleSheet, View, type NativeSyntheticEvent, type TextLayoutEventData } from "react-native";

import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { BorderWidth, ControlHeight, HitSlop, MaxFontSizeMultiplier, type Theme } from "@/theme";

export type RailTabProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
};

const MAX_LENGTH = 160;

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    tab: {
      width: ControlHeight.sm,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.pill,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      paddingVertical: spacing.md,
    },
    selected: { backgroundColor: colors.text, borderColor: colors.text },
    // Absolutely positioned so the unrotated text box is measured without affecting layout.
    measure: { position: "absolute", opacity: 0, width: MAX_LENGTH },
    rotated: { transform: [{ rotate: "90deg" }] },
  });

/** Vertical tab: the label reads top to bottom, rotated a quarter turn clockwise. */
const RailTab = ({ label, selected, onPress, testID }: RailTabProps) => {
  const { styles } = useThemeStyles(createStyles);
  const [length, setLength] = useState(0);
  const [lineHeight, setLineHeight] = useState(0);
  const ink = selected ? "textInverse" : "text";

  // Measured at a fixed wide box: an absolute child is otherwise clamped to the narrow tab and the label truncates.
  const onMeasure = (event: NativeSyntheticEvent<TextLayoutEventData>) => {
    const line = event.nativeEvent.lines[0];
    if (!line) return;
    setLength(Math.ceil(Math.min(line.width, MAX_LENGTH)));
    setLineHeight(Math.ceil(line.height));
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={HitSlop.sm}
      haptic="selection"
      onPress={onPress}
      style={[styles.tab, selected && styles.selected, length ? { height: length + 32 } : null]}
      testID={testID}
    >
      <Text variant="bodySmall" numberOfLines={1} style={styles.measure} onTextLayout={onMeasure} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
        {label}
      </Text>
      {length ? (
        <View style={{ width: lineHeight, height: length, alignItems: "center", justifyContent: "center" }}>
          <Text
            variant="bodySmall"
            color={ink}
            numberOfLines={1}
            maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
            style={[styles.rotated, { width: length }]}
          >
            {label}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
};

export default RailTab;
