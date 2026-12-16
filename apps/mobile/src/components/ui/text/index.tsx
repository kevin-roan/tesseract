import { Text as RNText, type TextProps as RNTextProps } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import type { TextVariant, ThemeColor } from "@/theme";

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  color?: ThemeColor;
  tabular?: boolean;
};

const Text = ({ variant = "body", color = "text", tabular = false, style, ...rest }: TextProps) => {
  const { text, colors } = useAppTheme();
  return <RNText {...rest} style={[text[variant], { color: colors[color] }, tabular && { fontVariant: ["tabular-nums"] }, style]} />;
};

export default Text;
