import { View } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { HitSlop, IconSize, type ThemeColor } from "@/theme";

import Pressable from "../pressable";
import Spinner from "../spinner";
import createStyles from "./styles";

export type IconButtonProps = {
  icon: Icon;
  /** Accessibility label. */
  label: string;
  onPress?: () => void;
  variant?: "ghost" | "filled" | "accent";
  color?: ThemeColor;
  active?: boolean;
  badge?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** Stays pressable while loading, for a button that cancels what it started. */
  cancellable?: boolean;
  /** Draws a 32dp box and keeps the touch target through hit slop. */
  compact?: boolean;
  testID?: string;
};

const IconButton = ({
  icon: IconComponent,
  label,
  onPress,
  variant = "ghost",
  color,
  active = false,
  badge = false,
  disabled = false,
  loading = false,
  cancellable = false,
  compact = false,
  testID,
}: IconButtonProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const ink = color ?? (variant === "accent" ? "accentInk" : active ? "text" : "textSecondary");
  const inert = disabled || (loading && !cancellable);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inert, busy: loading, selected: active }}
      disabled={inert}
      feedback="control"
      haptic="tap"
      hitSlop={compact ? HitSlop.sm : undefined}
      onPress={onPress}
      style={[styles.target, compact && styles.compact, disabled && styles.disabled]}
      testID={testID}
    >
      <View style={[styles.face, variant === "filled" && styles.filled, variant === "accent" && styles.accent, active && styles.active]}>
        {loading ? <Spinner color={ink} /> : <IconComponent size={IconSize.md} color={theme.colors[ink]} />}
      </View>
      {badge ? <View style={styles.dot} /> : null}
    </Pressable>
  );
};

export default IconButton;
