import { memo } from "react";
import { FlatList, View, type ListRenderItem } from "react-native";
import { CaretDownIcon, CaretRightIcon, GitDiffIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Notice from "@/components/ui/notice";
import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import type { DiffRow } from "../../types";
import { DIFF_COPY } from "../../utils/content";
import createStyles from "./styles";

export type DiffViewProps = {
  rows: readonly DiffRow[];
  loading: boolean;
  error: string | null;
  empty: boolean;
  emptyMessage?: string;
  truncated: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onToggle: (path: string) => void;
  testID?: string;
};

const keyOf = (row: DiffRow) => row.key;

const Row = memo(function Row({ row, onToggle }: { row: DiffRow; onToggle: (path: string) => void }) {
  const { styles } = useThemeStyles(createStyles);
  const { colors } = useAppTheme();

  switch (row.type) {
    case "file": {
      const { file, collapsed } = row;
      const Caret = collapsed ? CaretRightIcon : CaretDownIcon;
      return (
        <Pressable accessibilityRole="button" accessibilityLabel={file.path} accessibilityState={{ expanded: !collapsed }} haptic="tap" onPress={() => onToggle(file.path)} style={styles.file}>
          <Caret size={IconSize.xs} color={colors.textTertiary} />
          <Text variant="label" numberOfLines={1} ellipsizeMode="head" style={styles.fileName}>
            {file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}
          </Text>
          <View style={styles.stats}>
            {file.added > 0 ? <Text variant="caption" color="diffAddFg" tabular>{`+${file.added}`}</Text> : null}
            {file.removed > 0 ? <Text variant="caption" color="diffDelFg" tabular>{`−${file.removed}`}</Text> : null}
          </View>
        </Pressable>
      );
    }
    case "note":
      return (
        <View style={styles.note}>
          <Text variant="caption" color="textSecondary">{row.text}</Text>
        </View>
      );
    case "hunk":
      return (
        <View style={styles.hunk}>
          <Text variant="code" color="diffHunkFg" numberOfLines={1}>{row.header}</Text>
        </View>
      );
    case "line": {
      const { line } = row;
      const marker = line.kind === "add" ? "+" : line.kind === "del" ? "−" : " ";
      const tone = line.kind === "add" ? "diffAddFg" : line.kind === "del" ? "diffDelFg" : "textTertiary";
      const gutter = line.kind === "add" ? styles.addGutter : line.kind === "del" ? styles.delGutter : null;
      const numberColor = line.kind === "ctx" ? "textTertiary" : "textSecondary";
      return (
        <View style={[styles.line, line.kind === "add" && styles.add, line.kind === "del" && styles.del]}>
          <Text variant="code" color={numberColor} style={[styles.number, gutter]} tabular>{line.kind === "add" ? "" : line.old}</Text>
          <Text variant="code" color={numberColor} style={[styles.number, gutter]} tabular>{line.kind === "del" ? "" : line.new}</Text>
          <Text variant="code" color={tone} style={styles.marker}>{marker}</Text>
          <Text variant="code" style={styles.text}>{line.text}</Text>
        </View>
      );
    }
  }
});

const DiffView = ({ rows, loading, error, empty, emptyMessage = DIFF_COPY.emptyMessage, truncated, refreshing, onRefresh, onToggle, testID = "diff-view" }: DiffViewProps) => {
  const { styles } = useThemeStyles(createStyles);
  const renderItem: ListRenderItem<DiffRow> = ({ item }) => <Row row={item} onToggle={onToggle} />;

  if (loading) return <EmptyState loading title={DIFF_COPY.loading} />;
  if (error) return <EmptyState icon={GitDiffIcon} title={DIFF_COPY.failed} message={error} actionLabel={DIFF_COPY.tryAgain} onAction={onRefresh} />;
  if (empty) return <EmptyState icon={GitDiffIcon} title={DIFF_COPY.emptyTitle} message={emptyMessage} />;

  return (
    <FlatList
      data={rows}
      keyExtractor={keyOf}
      renderItem={renderItem}
      refreshing={refreshing}
      onRefresh={onRefresh}
      initialNumToRender={40}
      windowSize={9}
      ListHeaderComponent={truncated ? <View style={styles.banner}><Notice tone="warning" message={DIFF_COPY.truncated} /></View> : null}
      contentContainerStyle={styles.list}
      testID={testID}
    />
  );
};

export default DiffView;
