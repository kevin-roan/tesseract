import { ActivityIndicator } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import type { ThemeColor } from "@/theme";

export type SpinnerProps = { size?: "small" | "large"; color?: ThemeColor; label?: string; testID?: string };

const Spinner = ({ size = "small", color = "textSecondary", label = "Loading", testID }: SpinnerProps) => {
  const { colors } = useAppTheme();
  return <ActivityIndicator size={size} color={colors[color]} accessibilityLabel={label} testID={testID} />;
};

export default Spinner;
