import { View } from "react-native";
import type { DesktopSource } from "@tesseract/protocol";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import SegmentedControl from "@/components/ui/segmented-control";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useDesktopSources } from "../../hooks/use-desktop-sources";
import { DESKTOP_COPY } from "../../utils/content";
import { ACCESS_SEGMENTS } from "../../utils/segments";
import DesktopSourceCard from "../desktop-source-card";
import createStyles from "./styles";

const DesktopSourcesView = () => {
  const { styles } = useThemeStyles(createStyles);
  const desktop = useDesktopSources();
  const { problem, sections } = desktop;

  const grid = (sources: readonly DesktopSource[]) =>
    sources.length > 0 ? (
      <View style={styles.grid}>
        {sources.map((source) => (
          <DesktopSourceCard
            key={source.id}
            source={source}
            thumbnailVersion={desktop.thumbnailVersion}
            control={desktop.access === "control"}
            onOpen={desktop.open}
          />
        ))}
      </View>
    ) : null;

  return (
    <Screen
      header={<Header title={DESKTOP_COPY.title} subtitle={desktop.subtitle} onBack={desktop.nav.back} />}
      refreshing={desktop.refreshing}
      onRefresh={desktop.refresh}
      testID="desktop-sources"
    >
      {problem ? (
        <Notice
          tone={problem.tone}
          title={problem.title}
          message={problem.message}
          actionLabel={DESKTOP_COPY.retry}
          onAction={desktop.refresh}
          testID={`desktop-notice-${problem.id}`}
        />
      ) : null}
      {desktop.notices.map(({ id, ...notice }) => (
        <Notice key={id} {...notice} testID={`desktop-notice-${id}`} />
      ))}
      {desktop.loading ? <EmptyState loading title={DESKTOP_COPY.loading} /> : null}
      {desktop.canOpen ? (
        <>
          {desktop.canControl ? (
            <SegmentedControl
              segments={ACCESS_SEGMENTS}
              value={desktop.access}
              onChange={desktop.setAccess}
              accessibilityLabel={DESKTOP_COPY.access}
              testID="desktop-access"
            />
          ) : null}
          <ListSection
            title={DESKTOP_COPY.screens}
            count={sections.screens.length}
            empty={DESKTOP_COPY.noScreens}
            variant="plain"
            footnote={desktop.footnote}
            testID="desktop-screens"
          >
            {grid(sections.screens)}
          </ListSection>
          {desktop.showWindows ? (
            <ListSection
              title={DESKTOP_COPY.windows}
              count={sections.windows.length}
              empty={DESKTOP_COPY.noWindows}
              variant="plain"
              testID="desktop-windows"
            >
              {grid(sections.windows)}
            </ListSection>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
};

export default DesktopSourcesView;
