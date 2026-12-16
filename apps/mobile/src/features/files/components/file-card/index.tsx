import { TrashIcon } from "phosphor-react-native";
import type { Artifact } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import Text from "@/components/ui/text";
import ResourceItem from "@/features/sandbox/components/resource-item";

import type { LocalFileStatus } from "../../hooks/use-local-downloads";
import { FILES_COPY } from "../../utils/content";
import { fileIcon, fileMeta, fileSourceBadge, fileSubtitle } from "../../utils/describe";
import LocalFileActions, { LocalFileProgress } from "../local-file-actions";

export type FileCardProps = {
  artifact: Artifact;
  project: string | null;
  local: LocalFileStatus;
  onDownload: () => void;
  onShare: () => void;
  onTaildrop?: () => void;
  onDelete?: () => void;
  deleting?: boolean;
};

const FileCard = ({ artifact, project, local, onDownload, onShare, onTaildrop, onDelete, deleting = false }: FileCardProps) => {

  return (
      <ResourceItem
        icon={fileIcon(artifact.source)}
        title={artifact.fileName}
        subtitle={fileSubtitle(artifact, project)}
        meta={fileMeta(artifact)}
        badge={fileSourceBadge(artifact.source)}
        onPress={local.downloaded || local.progress !== undefined ? undefined : onDownload}
        footer={
          <>
            <LocalFileActions
              fileName={artifact.fileName}
              status={local}
              onDownload={onDownload}
              onShare={onShare}
              onTaildrop={onTaildrop}
            />
            {onDelete ? (
              <Button
                label={FILES_COPY.delete}
                icon={TrashIcon}
                variant="danger"
                size="sm"
                loading={deleting}
                onPress={onDelete}
                accessibilityLabel={`Delete ${artifact.fileName}`}
              />
            ) : null}
          </>
        }
      >
        {artifact.note ? (
          <Text variant="bodySmall" color="textSecondary" numberOfLines={4}>
            {artifact.note}
          </Text>
        ) : null}
        <LocalFileProgress fileName={artifact.fileName} status={local} />
      </ResourceItem>
  );
};

export default FileCard;
