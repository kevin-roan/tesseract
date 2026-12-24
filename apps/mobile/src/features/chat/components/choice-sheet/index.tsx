import { useCallback, useRef } from "react";
import { StyleSheet, View } from "react-native";
import type { Icon } from "phosphor-react-native";

import AccentedIcon from "@/components/ui/accented-icon";
import Badge from "@/components/ui/badge";
import Row from "@/components/ui/row";
import SearchField from "@/components/ui/search-field";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { useOptionSearch } from "../../hooks/use-option-search";
import { COMPOSER_PROVIDER_COPY } from "../../utils/content";
import type { ComposerOption } from "../../utils/options";

export type ChoiceSheetAction = { label: string; icon?: Icon; onPress: () => void };

export type ChoiceSheetProps = {
  visible: boolean;
  title: string;
  footnote?: string;
  options: readonly ComposerOption[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
  onDismissed?: () => void;
  /** Placeholder of a search field, shown once the list is long. */
  search?: string;
  /** A last row that leaves the sheet; runs once the sheet is gone. */
  action?: ChoiceSheetAction | null;
  testID?: string;
};

const createStyles = ({ spacing, gutter }: Theme) => StyleSheet.create({ footnote: { paddingHorizontal: gutter, paddingVertical: spacing.sm }, search: { paddingHorizontal: gutter, paddingBottom: spacing.sm } });

const ChoiceSheet = ({ visible, title, footnote, options, selectedId, onSelect, onClose, onDismissed, search, action, testID }: ChoiceSheetProps) => {
  const { styles } = useThemeStyles(createStyles);
  const finder = useOptionSearch(options, visible, search !== undefined);
  const leaving = useRef(false);
  const dismissed = useCallback(() => {
    if (leaving.current) action?.onPress();
    leaving.current = false;
    onDismissed?.();
  }, [action, onDismissed]);

  return (
    <Sheet visible={visible} title={title} onClose={onClose} onDismissed={dismissed} flush avoidKeyboard={finder.enabled} testID={testID}>
      {finder.enabled ? (
        <View style={styles.search}>
          <SearchField value={finder.query} onChangeText={finder.setQuery} placeholder={search} testID={testID ? `${testID}-search` : undefined} />
        </View>
      ) : null}
      {finder.options.length === 0 && finder.query ? (
        <View style={styles.footnote}>
          <Text variant="bodySmall" color="textSecondary">
            {COMPOSER_PROVIDER_COPY.noMatch}
          </Text>
        </View>
      ) : null}
      {finder.options.map((option) => (
        <Row
          key={option.id}
          title={option.label}
          subtitle={option.description}
          subtitleLines={2}
          icon={option.icon}
          iconColor={option.iconColor}
          leading={option.accent && option.icon ? <AccentedIcon icon={option.icon} color={option.iconColor} accent={option.accent} /> : undefined}
          checked={option.id === selectedId}
          disabled={option.disabled}
          trailing={option.badge ? <Badge label={option.badge} /> : undefined}
          accessibilityLabel={option.label}
          accessibilityHint={option.description}
          onPress={() => onSelect(option.id)}
        />
      ))}
      {action ? (
        <Row
          title={action.label}
          icon={action.icon}
          chevron
          onPress={() => {
            leaving.current = true;
            onClose();
          }}
          testID={testID ? `${testID}-action` : undefined}
        />
      ) : null}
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
