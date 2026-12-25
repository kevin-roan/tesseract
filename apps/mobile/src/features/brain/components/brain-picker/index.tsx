import { useState } from "react";
import { SectionList, StyleSheet, View, type SectionListRenderItem } from "react-native";
import { BrainIcon, ArrowSquareOutIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import SearchField from "@/components/ui/search-field";
import SelectionMark from "@/components/ui/selection-mark";
import Sheet from "@/components/ui/sheet";
import { SkeletonRows } from "@/components/ui/skeleton";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { useBrainPicker, type PickableContext, type PickableSection } from "../../hooks/use-brain-picker";
import type { ComposerBrainState } from "../../hooks/use-composer-brain";
import { BRAIN_COPY, BRAIN_PICKER_COPY } from "../../utils/content";
import ChatActions from "./chat-actions";

export type BrainPickerProps = {
  brain: ComposerBrainState;
  projectId: string | null;
  visible: boolean;
  onClose: () => void;
};

const createStyles = ({ spacing, gutter }: Theme) =>
  StyleSheet.create({
    inset: { paddingHorizontal: gutter, paddingBottom: spacing.sm },
    list: { flexGrow: 0, flexShrink: 1 },
    section: { paddingHorizontal: gutter, paddingTop: spacing.md, paddingBottom: spacing.xs },
  });

const keyOf = (context: PickableContext) => context.id;

const PickerSheet = ({ brain, projectId, visible, onClose }: BrainPickerProps) => {
  const { styles } = useThemeStyles(createStyles);
  const picker = useBrainPicker({ brain, projectId, visible, onClose });

  const renderItem: SectionListRenderItem<PickableContext, PickableSection> = ({ item }) => (
    <Row
      title={item.title}
      subtitle={[item.project, item.detail].filter(Boolean).join(" · ")}
      subtitleLines={2}
      leading={<SelectionMark selected={item.selected} />}
      trailing={item.badge ? <Badge label={item.badge.label} tone={item.badge.tone} inline /> : undefined}
      selected={item.selected}
      disabled={item.disabled}
      onPress={() => picker.toggle({ id: item.id, title: item.title })}
      testID={`brain-pick-${item.id}`}
    />
  );
  const renderSectionHeader = ({ section }: { section: PickableSection }) => (
    <View style={styles.section}>
      <Text variant="overline" color="textSecondary" accessibilityRole="header">
        {section.title}
      </Text>
    </View>
  );

  const empty = picker.loading ? (
    <SkeletonRows />
  ) : picker.unsupported ? (
    <EmptyState compact icon={BrainIcon} title={BRAIN_COPY.unsupportedTitle} message={BRAIN_COPY.unsupportedMessage} />
  ) : picker.error ? (
    <EmptyState compact icon={BrainIcon} title={BRAIN_COPY.failed} message={picker.error} actionLabel={BRAIN_COPY.retry} onAction={picker.retry} />
  ) : picker.empty ? (
    <EmptyState compact icon={BrainIcon} title={BRAIN_PICKER_COPY.emptyTitle} message={BRAIN_PICKER_COPY.emptyMessage} />
  ) : (
    <EmptyState compact icon={BrainIcon} title={BRAIN_COPY.noMatchTitle} message={BRAIN_COPY.noMatchMessage} />
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onDismissed={picker.onDismissed}
      title={BRAIN_COPY.title}
      scroll={false}
      flush
      avoidKeyboard
      footer={<Button label={BRAIN_PICKER_COPY.done(picker.count)} stretch onPress={onClose} testID="brain-picker-done" />}
      testID="brain-picker"
    >
      {picker.failure ? (
        <View style={styles.inset}>
          <Notice tone="danger" title={BRAIN_PICKER_COPY.actionFailed} message={picker.failure} onDismiss={picker.dismissFailure} testID="brain-picker-failure" />
        </View>
      ) : null}
      {picker.empty ? null : (
        <View style={styles.inset}>
          <SearchField value={picker.query} onChangeText={picker.setQuery} placeholder={BRAIN_COPY.search} testID="brain-picker-search" />
        </View>
      )}
      {picker.full ? (
        <View style={styles.inset}>
          <Text variant="caption" color="textSecondary">
            {BRAIN_PICKER_COPY.limit}
          </Text>
        </View>
      ) : null}
      <SectionList
        style={styles.list}
        sections={picker.sections}
        keyExtractor={keyOf}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={picker.query ? null : <ChatActions save={picker.save} updates={picker.updates} />}
        ListEmptyComponent={empty}
        ListFooterComponent={<Row title={BRAIN_PICKER_COPY.open} icon={ArrowSquareOutIcon} chevron onPress={picker.openBrain} testID="brain-picker-open" />}
      />
    </Sheet>
  );
};

/** Loads nothing until the brain is first opened. */
const BrainPicker = (props: BrainPickerProps) => {
  const [opened, setOpened] = useState(props.visible);
  if (props.visible && !opened) setOpened(true);
  return opened ? <PickerSheet {...props} /> : null;
};

export default BrainPicker;
