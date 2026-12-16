import { router } from "expo-router";
import { FileArrowDownIcon, FileIcon } from "phosphor-react-native";

import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Screen from "@/components/ui/screen";

import { useReceivedFiles } from "../../hooks/use-received-files";
import { TAILDROP_COPY } from "../../utils/content";
import { formatSize } from "../../utils/files";

const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

const ReceivedFilesView = () => {
  const files = useReceivedFiles();
  const empty = files.waiting.length === 0 && files.saved.length === 0;

  return (
    <Screen
      header={<Header title={TAILDROP_COPY.screenTitle} subtitle={TAILDROP_COPY.screenSubtitle} onBack={back} />}
      refreshing={files.refreshing}
      onRefresh={files.refresh}
      testID="received-files-screen"
    >
      {files.error ? <Notice tone="danger" message={files.error} /> : null}
      <ListSection
        title={TAILDROP_COPY.newTitle}
        loading={files.loading}
        empty={empty ? TAILDROP_COPY.empty : undefined}
        testID="received-files-waiting"
      >
        {files.waiting.map((file) => (
          <Row
            key={file.name}
            icon={FileArrowDownIcon}
            title={file.name}
            subtitle={formatSize(file.size)}
            value={TAILDROP_COPY.open}
            loading={files.opening === file.name}
            onPress={() => files.open(file)}
            onLongPress={() => void files.removeWaiting(file)}
            testID={`received-files-waiting-${file.name}`}
          />
        ))}
      </ListSection>
      {files.saved.length > 0 ? (
        <ListSection title={TAILDROP_COPY.savedTitle} testID="received-files-saved">
          {files.saved.map((file) => (
            <Row
              key={file.uri}
              icon={FileIcon}
              title={file.name}
              subtitle={formatSize(file.size)}
              chevron
              onPress={() => files.share(file)}
              onLongPress={() => void files.removeSaved(file)}
              testID={`received-files-saved-${file.name}`}
            />
          ))}
        </ListSection>
      ) : null}
    </Screen>
  );
};

export default ReceivedFilesView;
