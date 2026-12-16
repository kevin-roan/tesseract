import { CheckCircleIcon, DownloadSimpleIcon, PaperPlaneTiltIcon, ShareNetworkIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import JobProgress from "@/features/sandbox/components/job-progress";

import type { LocalFileStatus } from "../../hooks/use-local-downloads";
import { FILES_COPY } from "../../utils/content";
import { downloadLabel } from "../../utils/describe";

export type LocalFileActionsProps = {
  fileName: string;
  status: LocalFileStatus;
  onDownload: () => void;
  onShare: () => void;
  onTaildrop?: () => void;
};

const LocalFileActions = ({ fileName, status, onDownload, onShare, onTaildrop }: LocalFileActionsProps) => {
  const downloading = status.progress !== undefined;
  return (
    <>
      <Button
        label={downloadLabel(status)}
        icon={status.downloaded ? CheckCircleIcon : DownloadSimpleIcon}
        variant="secondary"
        size="sm"
        disabled={status.downloaded || downloading}
        onPress={onDownload}
        accessibilityLabel={status.downloaded ? `${fileName} is saved on this device` : `Download ${fileName}`}
      />
      <Button
        label={FILES_COPY.share}
        icon={ShareNetworkIcon}
        variant="secondary"
        size="sm"
        loading={status.sharing}
        onPress={onShare}
        accessibilityLabel={`Share ${fileName}`}
      />
      {onTaildrop ? (
        <Button
          label={FILES_COPY.taildrop}
          icon={PaperPlaneTiltIcon}
          variant="secondary"
          size="sm"
          onPress={onTaildrop}
          accessibilityLabel={`Send ${fileName} with Taildrop`}
        />
      ) : null}
    </>
  );
};

export const LocalFileProgress = ({ fileName, status }: Pick<LocalFileActionsProps, "fileName" | "status">) =>
  status.progress === undefined ? null : <JobProgress value={status.progress} label={`Downloading ${fileName}`} />;

export default LocalFileActions;
