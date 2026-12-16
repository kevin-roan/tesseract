import { View } from "react-native";
import { ArrowSquareOutIcon, ExportIcon } from "phosphor-react-native";
import type { BrowserTab } from "@tesseract/protocol";

import IconButton from "@/components/ui/icon-button";
import Row from "@/components/ui/row";

import { BROWSER_COPY, tabTitle } from "../../utils/browser";
import styles from "./styles";

export type BrowserTabRowProps = {
  tab: BrowserTab;
  onOpen: (tab: BrowserTab) => void;
  onShare: (tab: BrowserTab) => void;
};

const BrowserTabRow = ({ tab, onOpen, onShare }: BrowserTabRowProps) => {
  const title = tabTitle(tab);
  const reachable = tab.phoneUrl !== null;
  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <Row title={title} subtitle={tab.phoneUrl ?? tab.url} />
      </View>
      <IconButton icon={ArrowSquareOutIcon} label={BROWSER_COPY.openTab(title)} disabled={!reachable} onPress={() => onOpen(tab)} />
      <IconButton icon={ExportIcon} label={BROWSER_COPY.shareTab(title)} disabled={!reachable} onPress={() => onShare(tab)} />
    </View>
  );
};

export default BrowserTabRow;
