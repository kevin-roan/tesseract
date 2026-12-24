import { WarningIcon } from "phosphor-react-native";

import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";

import type { useReceivedFiles } from "../../hooks/use-received-files";
import { FILES_COPY } from "../../utils/content";
import ReceivedFileCard from "../received-file-card";

export type ReceivedFilesSectionProps = { received: ReturnType<typeof useReceivedFiles> };

const ReceivedFilesSection = ({ received }: ReceivedFilesSectionProps) => (
  <>
    {received.error ? (
      <Notice tone="danger" icon={WarningIcon} title={FILES_COPY.receivedFailed} message={received.error} actionLabel={FILES_COPY.retry} onAction={received.retry} />
    ) : null}
    {received.downloadError ? <Notice tone="danger" icon={WarningIcon} message={received.downloadError} /> : null}
    {received.files.length > 0 ? (
      <ListSection variant="plain" title={FILES_COPY.receivedTitle} testID="received-files-list">
        {received.files.map((file) => (
          <ReceivedFileCard
            key={file.name}
            file={file}
            local={received.localStatus(file)}
            onDownload={() => received.download(file)}
            onShare={() => received.share(file)}
          />
        ))}
      </ListSection>
    ) : null}
  </>
);

export default ReceivedFilesSection;
