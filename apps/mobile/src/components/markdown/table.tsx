import { isValidElement, memo, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, useWindowDimensions, View, type TextProps } from "react-native";

import type { MarkdownStyles } from "./styles";
import { columnSize, columnWidths, nodeText } from "./table-layout";

export type MarkdownTableProps = {
  header: ReactNode[][];
  rows: ReactNode[][][];
  styles: MarkdownStyles;
};

const isText = (node: ReactNode): node is ReactElement<TextProps> => isValidElement(node) && node.type === Text;

/** Joins neighbouring runs into one text, so bold and code flow within the sentence; images stay blocks of their own. */
function cellContent(nodes: ReactNode[]): ReactNode[] {
  const content: ReactNode[] = [];
  let runs: ReactElement<TextProps>[] = [];
  const flush = () => {
    if (runs.length === 0) return;
    const { textAlign } = StyleSheet.flatten(runs[0].props.style) ?? {};
    content.push(
      <Text key={`text-${content.length}`} style={{ textAlign }}>
        {runs}
      </Text>,
    );
    runs = [];
  };
  for (const node of nodes) {
    if (isText(node)) runs.push(node);
    else {
      flush();
      content.push(node);
    }
  }
  flush();
  return content;
}

/** A table whose columns follow their content and wrap to fit the screen; one with too many columns scrolls sideways. */
const MarkdownTable = ({ header, rows, styles }: MarkdownTableProps) => {
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [available, setAvailable] = useState(windowWidth);
  const lines = useMemo(() => [header, ...rows], [header, rows]);
  const columns = useMemo(() => {
    const padding = styles.tableCell.paddingHorizontal * 2 + StyleSheet.hairlineWidth;
    const fontSize = (styles.text.fontSize ?? 0) * fontScale;
    return header.map((_, column) => columnSize(lines.map((line) => nodeText(line[column])), fontSize, padding));
  }, [header, lines, styles, fontScale]);
  const widths = columnWidths(columns, available - StyleSheet.hairlineWidth * 2);

  return (
    <View style={styles.tableFrame} onLayout={({ nativeEvent }) => setAvailable(nativeEvent.layout.width)} testID="markdown-table">
      <ScrollView horizontal persistentScrollbar contentContainerStyle={styles.tableScroll}>
        <View style={styles.table}>
          {lines.map((line, row) => (
            <View key={row} style={[styles.tableRow, row === 0 ? styles.tableHeader : styles.tableRowDivider]}>
              {widths.map((width, column) => (
                <View key={column} style={[styles.tableCell, column > 0 && styles.tableColumnDivider, { width }]}>
                  {cellContent(line[column] ?? [])}
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
};

export default memo(MarkdownTable);
