import { FlatList, StyleSheet, View, type ListRenderItem } from "react-native";
import { ChatsCircleIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Row from "@/components/ui/row";
import SearchField from "@/components/ui/search-field";
import SelectionMark from "@/components/ui/selection-mark";
import Sheet from "@/components/ui/sheet";
import { SkeletonRows } from "@/components/ui/skeleton";
import { CHATS_TAB_COPY } from "@/features/chats/utils/content";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { PickableChat, VerdictChatPickerState } from "../../hooks/use-verdict-chat-picker";
import { VERDICT_PICKER_COPY } from "../../utils/content";

export type VerdictChatPickerProps = { picker: VerdictChatPickerState };

const createStyles = ({ spacing, gutter }: Theme) =>
  StyleSheet.create({
    search: { paddingHorizontal: gutter, paddingBottom: spacing.sm },
    list: { flexGrow: 0, flexShrink: 1 },
  });

const keyOf = (chat: PickableChat) => chat.runId;

const VerdictChatPicker = ({ picker }: VerdictChatPickerProps) => {
  const { styles } = useThemeStyles(createStyles);
  const renderItem: ListRenderItem<PickableChat> = ({ item }) => (
    <Row
      title={item.title}
      subtitle={item.place}
      meta={item.age}
      leading={<SelectionMark selected={item.selected} />}
      selected={item.selected}
      disabled={item.disabled}
      onPress={() => picker.toggle(item.runId)}
      testID={`verdict-picker-chat-${item.runId}`}
    />
  );

  return (
    <Sheet
      visible={picker.visible}
      onClose={picker.close}
      title={VERDICT_PICKER_COPY.title}
      scroll={false}
      flush
      avoidKeyboard
      footer={<Button label={VERDICT_PICKER_COPY.done(picker.count)} stretch onPress={picker.close} testID="verdict-picker-done" />}
      testID="verdict-picker"
    >
      <View style={styles.search}>
        <SearchField value={picker.query} onChangeText={picker.setQuery} placeholder={VERDICT_PICKER_COPY.search} testID="verdict-picker-search" />
      </View>
      <FlatList
        style={styles.list}
        data={picker.chats}
        keyExtractor={keyOf}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListFooterComponent={
          <Button
            label={picker.range === "all" ? CHATS_TAB_COPY.showRecent : CHATS_TAB_COPY.showAll}
            variant="ghost"
            onPress={picker.toggleRange}
            testID="verdict-picker-range"
          />
        }
        ListEmptyComponent={
          picker.loading ? (
            <SkeletonRows />
          ) : picker.failed ? (
            <EmptyState compact icon={ChatsCircleIcon} title={VERDICT_PICKER_COPY.failed} actionLabel={VERDICT_PICKER_COPY.retry} onAction={picker.retry} />
          ) : (
            <EmptyState compact icon={ChatsCircleIcon} title={picker.emptyTitle} message={VERDICT_PICKER_COPY.emptyMessage} />
          )
        }
      />
    </Sheet>
  );
};

export default VerdictChatPicker;
