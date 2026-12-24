import { memo } from "react";
import { Platform, Text, TextInput } from "react-native";

import type { TerminalLine } from "../../utils/emulator";
import { TERMINAL_COLORS } from "../../utils/palette";
import { styles } from "./styles";

export type TerminalOutputProps = {
  lines: readonly TerminalLine[];
  onSelectingChange: (selecting: boolean) => void;
};

const renderLines = (lines: readonly TerminalLine[]) =>
  lines.map((line, row) => (
    <Text key={row}>
      {line.map((run, index) => (
        <Text key={index} style={run.style}>
          {run.text}
        </Text>
      ))}
      {row < lines.length - 1 ? "\n" : ""}
    </Text>
  ));

/**
 * One block of text, so a selection can run across lines. On iOS only a read-only TextInput
 * offers selection handles; a selectable Text there can just copy everything.
 */
const TerminalOutput = ({ lines, onSelectingChange }: TerminalOutputProps) =>
  Platform.OS === "ios" ? (
    <TextInput
      multiline
      editable={false}
      scrollEnabled={false}
      allowFontScaling={false}
      selectionColor={TERMINAL_COLORS.selection}
      onSelectionChange={({ nativeEvent: { selection } }) => onSelectingChange(selection.start !== selection.end)}
      style={styles.text}
      testID="terminal-output"
    >
      <Text>{renderLines(lines)}</Text>
    </TextInput>
  ) : (
    <Text selectable allowFontScaling={false} selectionColor={TERMINAL_COLORS.selection} style={styles.text} testID="terminal-output">
      {renderLines(lines)}
    </Text>
  );

export default memo(TerminalOutput);
