import { useCallback } from "react";
import {
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  View,
  type SectionListRenderItem,
} from "react-native";
import { ChatsCircleIcon, MagnifyingGlassIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import EmptyState from "@/components/ui/empty-state";
import Menu from "@/components/ui/menu";
import Screen from "@/components/ui/screen";
import { SkeletonRows } from "@/components/ui/skeleton";
import Text from "@/components/ui/text";
import ChatComposer from "@/features/chat/components/chat-composer";
import MachineHeader from "@/features/machines/components/machine-header";
import MachineNotices from "@/features/machines/components/machine-notices";
import { frameworkIcon } from "@/features/sandbox/utils/icons";
import { frameworkLabel } from "@/features/sandbox/utils/labels";
import SelectionBar from "@/features/verdicts/components/selection-bar";
import VerdictsStrip from "@/features/verdicts/components/verdicts-strip";
import { canSelect } from "@/features/verdicts/utils/selection";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { useChatsTab } from "../../hooks/use-chats-tab";
import { CHATS_TAB_COPY } from "../../utils/content";
import type {
  Conversation,
  ConversationSection,
} from "../../utils/conversations";
import { conversationAge, conversationDetail } from "../../utils/describe";
import ChatsToolbar from "../chats-toolbar";
import ConversationRow from "../conversation-row";
import RailTab from "../rail-tab";
import StatusBanner from "../status-banner";

const createStyles = ({ colors, spacing, gutter }: Theme) =>
  StyleSheet.create({
    content: { flexGrow: 1, paddingBottom: spacing.base },
    body: { flex: 1, flexDirection: "row" },
    rail: { flexGrow: 0, paddingLeft: gutter },
    railContent: {
      gap: spacing.sm,
      paddingTop: spacing.md,
      paddingRight: spacing.sm,
      paddingBottom: spacing.base,
      alignItems: "center",
    },
    list: { flex: 1 },
    section: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: gutter,
      paddingTop: spacing.md,
      paddingBottom: spacing.xs,
      backgroundColor: colors.background,
    },
  });

const keyOf = (item: Conversation) => item.id;

const ChatsView = () => {
  const { theme, styles } = useThemeStyles(createStyles);
  const chats = useChatsTab();
  const { list, open, longPress, selection, menu } = chats;
  const { active: selecting, selected } = selection;
  const { projectName, now } = list;

  const renderItem: SectionListRenderItem<Conversation, ConversationSection> =
    useCallback(
      ({ item }) => (
        <ConversationRow
          item={item}
          detail={conversationDetail(item, projectName)}
          age={conversationAge(item, now)}
          onOpen={open}
          onLongPress={longPress}
          selecting={selecting}
          selected={selected(item)}
          disabled={selecting && !canSelect(item)}
        />
      ),
      [projectName, now, open, longPress, selecting, selected],
    );

  const renderSectionHeader = useCallback(
    ({ section }: { section: ConversationSection }) => (
      <View style={styles.section}>
        <Text
          variant="overline"
          color="textSecondary"
          accessibilityRole="header"
        >
          {section.title}
        </Text>
        {section.framework ? (
          <Badge
            label={frameworkLabel(section.framework)}
            icon={frameworkIcon(section.framework)}
            inline
            testID={`chats-section-framework-${section.key}`}
          />
        ) : null}
      </View>
    ),
    [styles],
  );

  return (
    <Screen
      scroll={false}
      header={<MachineHeader actions={chats.actions} />}
      footer={
        selecting ? (
          <SelectionBar
            count={selection.count}
            onConfirm={selection.verdict}
            onCancel={selection.clear}
          />
        ) : (
          <ChatComposer
            composer={chats.composer}
            placeholder={CHATS_TAB_COPY.composer}
            banner={
              chats.status ? <StatusBanner status={chats.status} /> : null
            }
            testID="home-composer"
          />
        )
      }
      testID="chats-screen"
    >
      <MachineNotices
        {...chats.problems}
        onPair={chats.nav.pair}
        onRetry={list.refetch}
      />
      {list.empty ? null : (
        <ChatsToolbar
          list={list}
          searchAction={chats.searchAction}
          onClearAll={chats.clearAll}
          onSelect={selection.start}
        />
      )}
      <View style={styles.body}>
        {list.empty ? null : (
          <ScrollView
            style={styles.rail}
            contentContainerStyle={styles.railContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            testID="chats-projects"
          >
            {list.projectChips.map((chip) => (
              <RailTab
                key={chip.id}
                label={chip.label}
                selected={list.projectId === chip.id}
                onPress={() =>
                  list.setProjectId(list.projectId === chip.id ? null : chip.id)
                }
                testID={`chats-project-${chip.id}`}
              />
            ))}
          </ScrollView>
        )}
        <SectionList
          style={styles.list}
          sections={list.sections}
          keyExtractor={keyOf}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={selecting ? null : <VerdictsStrip />}
          initialNumToRender={14}
          windowSize={9}
          maxToRenderPerBatch={12}
          updateCellsBatchingPeriod={50}
          ListEmptyComponent={
            list.loading ? (
              <SkeletonRows count={6} />
            ) : list.onlyOlder ? (
              <EmptyState
                icon={ChatsCircleIcon}
                title={CHATS_TAB_COPY.olderTitle}
                message={CHATS_TAB_COPY.olderMessage}
                actionLabel={CHATS_TAB_COPY.showAll}
                onAction={list.toggleRange}
              />
            ) : !list.empty ? (
              <EmptyState
                icon={MagnifyingGlassIcon}
                title={CHATS_TAB_COPY.noMatchTitle}
                message={CHATS_TAB_COPY.noMatchMessage}
                actionLabel={CHATS_TAB_COPY.clear}
                onAction={list.clear}
              />
            ) : list.error ? null : (
              <EmptyState
                icon={ChatsCircleIcon}
                title={CHATS_TAB_COPY.emptyTitle}
                message={CHATS_TAB_COPY.emptyMessage}
              />
            )
          }
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          refreshControl={
            <RefreshControl
              refreshing={chats.refreshing}
              onRefresh={chats.refresh}
              tintColor={theme.colors.textSecondary}
            />
          }
          testID="chats-list"
        />
      </View>
      <Menu
        visible={menu.visible}
        title={menu.title}
        items={menu.items}
        onClose={menu.close}
        testID="chat-menu"
      />
    </Screen>
  );
};

export default ChatsView;
