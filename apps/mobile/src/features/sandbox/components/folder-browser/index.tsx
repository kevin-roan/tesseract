import { View } from "react-native";
import { FolderIcon, FolderSimpleIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { FolderBrowserState } from "../../hooks/use-folder-browser";
import { HOST_FOLDERS_COPY as COPY } from "../../utils/host-folders";
import ChoiceTabs from "../choice-tabs";
import createStyles from "./styles";

export type FolderBrowserProps = {
  browser: FolderBrowserState;
};

const FolderBrowser = ({ browser }: FolderBrowserProps) => {
  const { styles } = useThemeStyles(createStyles);

  if (browser.error) {
    return (
      <View style={styles.error}>
        <EmptyState
          compact
          icon={FolderSimpleIcon}
          title={COPY.failedTitle}
          message={browser.error}
          actionLabel={COPY.retry}
          onAction={browser.retry}
          testID="folder-browser-error"
        />
        <Row title={COPY.backHome} icon={FolderIcon} onPress={browser.home} />
      </View>
    );
  }

  return (
    <>
      <Text variant="bodySmall" color="textSecondary">
        {COPY.hint}
      </Text>
      <ChoiceTabs options={browser.crumbs} selectedId={browser.path} onSelect={browser.open} testID="folder-crumbs" />
      {browser.chooseError ? <Notice tone="danger" message={browser.chooseError} /> : null}
      <ListSection
        loading={browser.loading}
        empty={<EmptyState compact icon={FolderSimpleIcon} title={COPY.empty} />}
        testID="folder-browser"
      >
        {browser.entries.map((folder) => (
          <Row
            key={folder.path}
            icon={FolderIcon}
            title={folder.name}
            trailing={
              folder.git || folder.projectId ? (
                <View style={styles.badges}>
                  {folder.git ? <Badge label={COPY.git} /> : null}
                  {folder.projectId ? <Badge label={COPY.added} tone="success" /> : null}
                </View>
              ) : undefined
            }
            chevron
            accessibilityLabel={COPY.folderLabel(folder.name, folder.git, folder.projectId !== null)}
            onPress={() => browser.open(folder.path)}
            testID={`folder-${folder.name}`}
          />
        ))}
      </ListSection>
    </>
  );
};

export default FolderBrowser;
