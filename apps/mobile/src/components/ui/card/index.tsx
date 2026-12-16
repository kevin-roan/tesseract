import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { BorderWidth, type Theme } from "@/theme";

import Pressable from "../pressable";

export type CardProps = {
  children: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  /** Background wash, e.g. a project tint. */
  wash?: string;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      overflow: "hidden",
    },
    padded: { padding: spacing.base, gap: spacing.md },
  });

const Card = ({ children, onPress, onLongPress, accessibilityLabel, wash, padded = true, style, testID }: CardProps) => {
  const { styles } = useThemeStyles(createStyles);
  const merged = [styles.card, padded && styles.padded, wash ? { backgroundColor: wash } : null, style];

  if (!onPress && !onLongPress) {
    return (
      <View style={merged} testID={testID}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      feedback="card"
      haptic="tap"
      onPress={onPress}
      onLongPress={onLongPress}
      style={merged}
      testID={testID}
    >
      {children}
    </Pressable>
  );
};

export default Card;
