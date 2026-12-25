import { Platform, TextInput, type StyleProp, type TextStyle } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import type { TextVariant, ThemeColor } from "@/theme";

import Text from "../text";
import styles from "./styles";

export type SelectableTextProps = {
  children: string;
  variant?: TextVariant;
  color?: ThemeColor;
  style?: StyleProp<TextStyle>;
  testID?: string;
};

const SelectableText = ({ children, variant = "body", color = "text", style, testID }: SelectableTextProps) => {
  const { text, colors } = useAppTheme();

  if (Platform.OS === "ios") {
    return (
      <TextInput
        value={children}
        editable={false}
        multiline
        scrollEnabled={false}
        selectionColor={colors.accent}
        style={[text[variant], { color: colors[color] }, styles.input, style]}
        testID={testID}
      />
    );
  }

  return (
    <Text variant={variant} color={color} selectable selectionColor={colors.accent} style={style} testID={testID}>
      {children}
    </Text>
  );
};

export default SelectableText;
