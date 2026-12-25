import { useCallback } from "react";
import { RefreshControl, SectionList, StyleSheet, View, type SectionListRenderItem } from "react-native";
import type { BrainContext } from "@tesseract/protocol";
import { MagnifyingGlassIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import SearchField from "@/components/ui/search-field";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { BRAIN_COPY } from "../../utils/content";
import type { BrainSection } from "../../utils/contexts";
import BrainContextRow from "../brain-context-row";

export type BrainListProps = {
  sections: readonly BrainSection[];
  now: number;
  query: string;
  onQueryChange: (query: string) => void;
  onOpen: (id: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
};

const createStyles = ({ colors, spacing, gutter, maxContentWidth }: Theme) =>
  StyleSheet.create({
    root: { flex: 1, width: "100%", maxWidth: maxContentWidth, alignSelf: "center" },
    search: { paddingHorizontal: gutter, paddingBottom: spacing.sm },
    list: { flex: 1 },
    content: { flexGrow: 1, paddingBottom: spacing.xl },
    section: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs, backgroundColor: colors.background },
  });

const keyOf = (context: BrainContext) => context.id;

const BrainList = ({ sections, now, query, onQueryChange, onOpen, refreshing, onRefresh }: BrainListProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const renderItem = useCallback<SectionListRenderItem<BrainContext, BrainSection>>(({ item }) => <BrainContextRow context={item} now={now} onOpen={onOpen} />, [now, onOpen]);
  const renderSectionHeader = useCallback(
    ({ section }: { section: BrainSection }) => (
      <View style={styles.section}>
        <Text variant="overline" color="textSecondary" accessibilityRole="header">
          {section.title}
        </Text>
      </View>
    ),
    [styles],
  );

  return (
    <View style={styles.root}>
      <View style={styles.search}>
        <SearchField value={query} onChangeText={onQueryChange} placeholder={BRAIN_COPY.search} testID="brain-search" />
      </View>
      <SectionList
        style={styles.list}
        contentContainerStyle={styles.content}
        sections={sections}
        keyExtractor={keyOf}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          <EmptyState
            icon={MagnifyingGlassIcon}
            title={BRAIN_COPY.noMatchTitle}
            message={BRAIN_COPY.noMatchMessage}
            actionLabel={BRAIN_COPY.clearSearch}
            onAction={() => onQueryChange("")}
          />
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.textSecondary} />}
        testID="brain-list"
      />
    </View>
  );
};

export default BrainList;
