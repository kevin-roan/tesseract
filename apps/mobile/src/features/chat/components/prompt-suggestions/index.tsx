import { ScrollView, StyleSheet } from "react-native";

import Chip from "@/components/ui/chip";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { PromptSuggestion } from "../../utils/suggestions";

export type PromptSuggestionsProps = {
  suggestions: PromptSuggestion[];
  onSelect: (suggestion: PromptSuggestion) => void;
};

const createStyles = ({ spacing }: Theme) => StyleSheet.create({ scroll: { flexGrow: 0 }, content: { gap: spacing.sm, paddingBottom: spacing.sm } });

const PromptSuggestions = ({ suggestions, onSelect }: PromptSuggestionsProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.content}
    >
      {suggestions.map((suggestion) => (
        <Chip key={suggestion.id} label={suggestion.label} onPress={() => onSelect(suggestion)} />
      ))}
    </ScrollView>
  );
};

export default PromptSuggestions;
