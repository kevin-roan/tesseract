import type { ReceivedFile } from "@tesseract/protocol";
import { FileArrowDownIcon } from "phosphor-react-native";

import ResourceItem from "@/features/sandbox/components/resource-item";

import type { LocalFileStatus } from "../../hooks/use-local-downloads";
import { receivedFileSubtitle } from "../../utils/describe";
import LocalFileActions, { LocalFileProgress } from "../local-file-actions";

export type ReceivedFileCardProps = {
  file: ReceivedFile;
  local: LocalFileStatus;
  onDownload: () => void;
  onShare: () => void;
};

const ReceivedFileCard = ({ file, local, onDownload, onShare }: ReceivedFileCardProps) => (
  <ResourceItem
    icon={FileArrowDownIcon}
    title={file.name}
    subtitle={receivedFileSubtitle(file)}
    onPress={local.downloaded || local.progress !== undefined ? undefined : onDownload}
    footer={<LocalFileActions fileName={file.name} status={local} onDownload={onDownload} onShare={onShare} />}
  >
    <LocalFileProgress fileName={file.name} status={local} />
  </ResourceItem>
);

export default ReceivedFileCard;
