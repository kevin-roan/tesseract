import { StyleSheet, View } from "react-native";

import Badge from "@/components/ui/badge";
import Row from "@/components/ui/row";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { ComposerOption } from "../../utils/options";

export type ChoiceSheetProps = {
  visible: boolean;
  title: string;
  footnote?: string;
  options: readonly ComposerOption[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
  onDismissed?: () => void;
  testID?: string;
};

const createStyles = ({ spacing, gutter }: Theme) => StyleSheet.create({ footnote: { paddingHorizontal: gutter, paddingVertical: spacing.sm } });

const ChoiceSheet = ({ visible, title, footnote, options, selectedId, onSelect, onClose, onDismissed, testID }: ChoiceSheetProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <Sheet visible={visible} title={title} onClose={onClose} onDismissed={onDismissed} flush testID={testID}>
      {options.map((option) => (
        <Row
          key={option.id}
          title={option.label}
          subtitle={option.description}
          subtitleLines={2}
          icon={option.icon}
          checked={option.id === selectedId}
          disabled={option.disabled}
          trailing={option.badge ? <Badge label={option.badge} /> : undefined}
          accessibilityLabel={option.label}
          accessibilityHint={option.description}
          onPress={() => onSelect(option.id)}
        />
      ))}
      {footnote ? (
        <View style={styles.footnote}>
          <Text variant="caption" color="textTertiary">
            {footnote}
          </Text>
        </View>
      ) : null}
    </Sheet>
  );
};

export default ChoiceSheet;
