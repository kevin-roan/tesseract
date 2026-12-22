import { View } from "react-native";

import Pressable from "@/components/ui/pressable";
import SelectionMark from "@/components/ui/selection-mark";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import createStyles from "./styles";

export type QuestionOptionProps = {
  label: string;
  description?: string;
  multiple: boolean;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
};

const QuestionOption = ({ label, description, multiple, checked, disabled, onToggle }: QuestionOptionProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <Pressable
      accessibilityRole={multiple ? "checkbox" : "radio"}
      accessibilityLabel={label}
      accessibilityHint={description || undefined}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      haptic="selection"
      onPress={onToggle}
      style={[styles.option, checked && styles.checked]}
    >
      <SelectionMark selected={checked} />
      <View style={styles.optionText}>
        <Text variant="body">{label}</Text>
        {description ? (
          <Text variant="bodySmall" color="textSecondary">
            {description}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
};

export default QuestionOption;
