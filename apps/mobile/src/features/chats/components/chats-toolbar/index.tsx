import { StyleSheet, View } from "react-native";
import { FunnelSimpleIcon, type Icon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import Menu from "@/components/ui/menu";
import PillTabs from "@/components/ui/pill-tabs";
import SearchField from "@/components/ui/search-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { useConversations } from "../../hooks/use-conversations";
import { CHATS_TAB_COPY } from "../../utils/content";

export type ChatsToolbarProps = {
  list: ReturnType<typeof useConversations>;
  searchAction: { icon: Icon; label: string };
};

const createStyles = ({ spacing, gutter }: Theme) =>
  StyleSheet.create({
    bar: { paddingHorizontal: gutter, paddingTop: spacing.sm, gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center" },
    tabs: { flex: 1 },
  });

const ChatsToolbar = ({ list, searchAction }: ChatsToolbarProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.bar}>
      <View style={styles.row}>
        <View style={styles.tabs}>
          <PillTabs options={list.filters} value={list.filter} onChange={list.setFilter} testID="chats-filter" />
        </View>
        <IconButton {...searchAction} active={list.searching} onPress={list.toggleSearch} testID="chats-search-toggle" />
        <IconButton icon={FunnelSimpleIcon} label={CHATS_TAB_COPY.options} active={list.narrowed} onPress={list.openOptions} testID="chats-options" />
      </View>
      {list.searching ? (
        <SearchField value={list.query} onChangeText={list.setQuery} placeholder={CHATS_TAB_COPY.search} autoFocus testID="chats-search" />
      ) : null}
      <Menu visible={list.optionsOpen} title={CHATS_TAB_COPY.options} items={list.options} onClose={list.closeOptions} testID="chats-menu" />
    </View>
  );
};

export default ChatsToolbar;
