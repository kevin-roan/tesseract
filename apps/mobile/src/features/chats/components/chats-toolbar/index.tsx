import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { CheckSquareIcon, FunnelSimpleIcon, TrashIcon, type Icon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import Menu from "@/components/ui/menu";
import PillTabs from "@/components/ui/pill-tabs";
import SearchField from "@/components/ui/search-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";
import { SELECTION_COPY } from "@/features/verdicts/utils/content";

import type { useConversations } from "../../hooks/use-conversations";
import { CHATS_TAB_COPY } from "../../utils/content";

export type ChatsToolbarProps = {
  list: ReturnType<typeof useConversations>;
  searchAction: { icon: Icon; label: string };
  onClearAll: () => void;
  onSelect: () => void;
};

const createStyles = ({ spacing, gutter }: Theme) =>
  StyleSheet.create({
    bar: { paddingHorizontal: gutter, paddingTop: spacing.sm, gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center" },
    tabs: { flex: 1 },
  });

const ChatsToolbar = ({ list, searchAction, onClearAll, onSelect }: ChatsToolbarProps) => {
  const { styles } = useThemeStyles(createStyles);
  const items = useMemo(
    () => [
      { id: "select", label: SELECTION_COPY.selectChats, icon: CheckSquareIcon, onPress: onSelect },
      ...list.options,
      { id: "clear-all", label: CHATS_TAB_COPY.clearAll, icon: TrashIcon, destructive: true, onPress: onClearAll },
    ],
    [list.options, onClearAll, onSelect],
  );
  return (
    <View style={styles.bar}>
      <View style={styles.row}>
        <View style={styles.tabs}>
          <PillTabs options={list.filters} value={list.filter} onChange={list.setFilter} compact testID="chats-filter" />
        </View>
        <IconButton {...searchAction} active={list.searching} onPress={list.toggleSearch} testID="chats-search-toggle" />
        <IconButton icon={FunnelSimpleIcon} label={CHATS_TAB_COPY.options} active={list.narrowed} onPress={list.openOptions} testID="chats-options" />
      </View>
      {list.searching ? (
        <SearchField value={list.query} onChangeText={list.setQuery} placeholder={CHATS_TAB_COPY.search} autoFocus testID="chats-search" />
      ) : null}
      <Menu visible={list.optionsOpen} title={CHATS_TAB_COPY.options} items={items} onClose={list.closeOptions} testID="chats-menu" />
    </View>
  );
};

export default ChatsToolbar;
