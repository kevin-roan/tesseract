import { View } from "react-native";
import { ArrowSquareOutIcon, ExportIcon, GlobeXIcon, WarningIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Sheet from "@/components/ui/sheet";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useBrowserSheet } from "../../hooks/use-browser-sheet";
import { BROWSER_COPY, tabTitle } from "../../utils/browser";
import BrowserTabRow from "../browser-tab-row";
import createStyles from "./styles";

export type BrowserSheetProps = {
  visible: boolean;
  onClose: () => void;
};

const BrowserSheet = ({ visible, onClose }: BrowserSheetProps) => {
  const { styles } = useThemeStyles(createStyles);
  const browser = useBrowserSheet(visible);
  const { summary } = browser;

  return (
    <Sheet visible={visible} onClose={onClose} title={BROWSER_COPY.title} testID="browser-sheet">
      {browser.error && !summary ? (
        <EmptyState
          compact
          icon={WarningIcon}
          title={BROWSER_COPY.errorTitle}
          message={browser.error}
          actionLabel={BROWSER_COPY.retry}
          onAction={browser.refresh}
        />
      ) : !summary ? (
        <EmptyState compact loading title={BROWSER_COPY.loading} />
      ) : summary.kind === "unavailable" ? (
        <EmptyState
          compact
          icon={GlobeXIcon}
          loading={browser.refreshing}
          title={BROWSER_COPY.unavailableTitle}
          message={BROWSER_COPY.unavailableMessage}
          actionLabel={BROWSER_COPY.retry}
          onAction={browser.refresh}
        />
      ) : summary.kind === "empty" ? (
        <EmptyState
          compact
          icon={GlobeXIcon}
          loading={browser.refreshing}
          title={BROWSER_COPY.emptyTitle}
          message={BROWSER_COPY.emptyMessage}
          actionLabel={BROWSER_COPY.refresh}
          onAction={browser.refresh}
        />
      ) : (
        <>
          <ListSection footnote={BROWSER_COPY.subtitle}>
            <Row title={tabTitle(summary.current)} titleLines={2} />
            <Row title={BROWSER_COPY.inSandbox} subtitle={summary.current.url} monoSubtitle subtitleLines={3} />
            {summary.current.phoneUrl ? (
              <Row title={BROWSER_COPY.onPhone} subtitle={summary.current.phoneUrl} monoSubtitle subtitleLines={3} />
            ) : null}
          </ListSection>
          {summary.current.phoneUrl ? null : <Notice tone="warning" icon={WarningIcon} message={BROWSER_COPY.noPhoneUrl} />}
          <View style={styles.actions}>
            <Button
              label={BROWSER_COPY.open}
              icon={ArrowSquareOutIcon}
              disabled={!summary.current.phoneUrl}
              onPress={() => browser.open(summary.current)}
            />
            <Button
              label={BROWSER_COPY.share}
              icon={ExportIcon}
              variant="secondary"
              disabled={!summary.current.phoneUrl}
              onPress={() => browser.share(summary.current)}
            />
          </View>
          {browser.openError ? <Notice tone="danger" message={browser.openError} /> : null}
          {summary.others.length > 0 ? (
            <ListSection title={BROWSER_COPY.others}>
              {summary.others.map((tab) => (
                <BrowserTabRow key={tab.id} tab={tab} onOpen={browser.open} onShare={browser.share} />
              ))}
            </ListSection>
          ) : null}
        </>
      )}
    </Sheet>
  );
};

export default BrowserSheet;
