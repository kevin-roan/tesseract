import { View } from "react-native";
import { AppWindowIcon, SkullIcon, XIcon } from "phosphor-react-native";
import type { DisplayWindow } from "@tesseract/protocol";

import IconButton from "@/components/ui/icon-button";
import Row from "@/components/ui/row";

import { WINDOWS_COPY, windowDetail, windowTitle } from "../../utils/windows";
import styles from "./styles";

export type DisplayWindowRowProps = {
  window: DisplayWindow;
  busy: boolean;
  onActivate: (window: DisplayWindow) => void;
  onClose: (window: DisplayWindow) => void;
  onForceQuit: (window: DisplayWindow) => void;
};

const DisplayWindowRow = ({ window, busy, onActivate, onClose, onForceQuit }: DisplayWindowRowProps) => {
  const title = windowTitle(window);
  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <Row
          title={title}
          subtitle={windowDetail(window) ?? undefined}
          icon={AppWindowIcon}
          iconColor={window.active ? "text" : "textSecondary"}
          selected={window.active}
          disabled={busy}
          onPress={() => onActivate(window)}
          accessibilityLabel={WINDOWS_COPY.activate(title)}
        />
      </View>
      <IconButton icon={SkullIcon} label={WINDOWS_COPY.forceQuit(title)} color="danger" disabled={busy} onPress={() => onForceQuit(window)} />
      <IconButton icon={XIcon} label={WINDOWS_COPY.close(title)} disabled={busy} onPress={() => onClose(window)} />
    </View>
  );
};

export default DisplayWindowRow;
