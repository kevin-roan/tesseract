import { SparkleIcon, TerminalIcon, XIcon } from "phosphor-react-native";
import type { TerminalInfo } from "@tesseract/protocol";
import { View } from "react-native";

import IconButton from "@/components/ui/icon-button";
import IconTile from "@/components/ui/icon-tile";
import Row from "@/components/ui/row";
import { terminalMeta } from "@/features/sandbox/utils/describe";
import { terminalKindLabel } from "@/features/sandbox/utils/labels";

import { TERMINALS_COPY } from "../../utils/content";
import styles from "./styles";

export type TerminalRowProps = {
  terminal: TerminalInfo;
  projectName: string | null;
  closing?: boolean;
  onOpen: () => void;
  onClose?: () => void;
};

const TerminalRow = ({ terminal, projectName, closing = false, onOpen, onClose }: TerminalRowProps) => {
  const title = terminal.title || terminalKindLabel(terminal.kind);
  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <Row
          title={title}
          subtitle={terminalMeta(terminal, projectName)}
          leading={<IconTile icon={terminal.kind === "claude" ? SparkleIcon : TerminalIcon} tone={terminal.kind === "claude" ? "info" : "neutral"} />}
          onPress={onOpen}
          testID={`terminal-${terminal.id}`}
        />
      </View>
      {onClose ? <IconButton icon={XIcon} label={TERMINALS_COPY.close(title)} loading={closing} onPress={onClose} /> : null}
    </View>
  );
};

export default TerminalRow;
