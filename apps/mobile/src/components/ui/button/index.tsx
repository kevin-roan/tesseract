import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize, MaxFontSizeMultiplier } from "@/theme";

import Pressable from "../pressable";
import Spinner from "../spinner";
import Text from "../text";
import createStyles, { buttonInk, type ButtonSize, type ButtonVariant } from "./styles";

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: Icon;
  loading?: boolean;
  disabled?: boolean;
  stretch?: boolean;
  /** Defaults to `label`. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

const Button = ({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon: IconComponent,
  loading = false,
  disabled = false,
  stretch = false,
  accessibilityLabel = label,
  accessibilityHint,
  testID,
}: ButtonProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const inert = disabled || loading;
  const ink = buttonInk(variant);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inert, busy: loading }}
      disabled={inert}
      feedback="control"
      haptic="tap"
      hitSlop={styles.hitSlop(size)}
      onPress={onPress}
      style={[
        styles.base,
        styles.fill(variant),
        styles.size(size),
        variant === "secondary" && styles.outlined,
        stretch ? styles.stretch : styles.hug,
        disabled && styles.disabled,
      ]}
      testID={testID}
    >
      {loading ? <Spinner color={ink} /> : IconComponent ? <IconComponent size={IconSize.sm} color={theme.colors[ink]} /> : null}
      <Text
        variant={size === "sm" ? "label" : "button"}
        color={ink}
        numberOfLines={1}
        maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
        style={styles.label}
      >
        {label}
      </Text>
    </Pressable>
  );
};

export default Button;
