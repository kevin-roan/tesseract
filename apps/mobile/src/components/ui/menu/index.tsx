import { useCallback, useRef } from "react";
import { StyleSheet, View } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import Row from "../row";
import Sheet from "../sheet";
import Text from "../text";

export type MenuItem = {
  id: string;
  label: string;
  detail?: string;
  icon?: Icon;
  selected?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

export type MenuProps = {
  visible: boolean;
  items: readonly MenuItem[];
  onClose: () => void;
  /** Called at once with the item's id; the item's own `onPress` waits until the sheet is gone. */
  onSelect?: (id: string) => void;
  onDismissed?: () => void;
  title?: string;
  footnote?: string;
  testID?: string;
};

const createStyles = ({ spacing }: Theme) => StyleSheet.create({ footnote: { padding: spacing.base } });

const Menu = ({ visible, items, onClose, onSelect, onDismissed, title, footnote, testID }: MenuProps) => {
  const { styles } = useThemeStyles(createStyles);
  const pending = useRef<(() => void) | null>(null);

  const dismissed = useCallback(() => {
    const action = pending.current;
    pending.current = null;
    action?.();
    onDismissed?.();
  }, [onDismissed]);

  return (
    <Sheet visible={visible} onClose={onClose} onDismissed={dismissed} title={title} flush testID={testID}>
      {items.map((item) => (
        <Row
          key={item.id}
          title={item.label}
          subtitle={item.detail}
          subtitleLines={2}
          icon={item.icon}
          checked={item.selected}
          destructive={item.destructive}
          disabled={item.disabled}
          onPress={() => {
            pending.current = item.onPress ?? null;
            onSelect?.(item.id);
            onClose();
          }}
          testID={testID ? `${testID}-${item.id}` : undefined}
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

export default Menu;
