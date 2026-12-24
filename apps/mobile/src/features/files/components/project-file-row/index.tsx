import type { ProjectFile } from "@tesseract/protocol";

import Row from "@/components/ui/row";
import ResourceItem from "@/features/sandbox/components/resource-item";

import type { LocalFileStatus } from "../../hooks/use-local-downloads";
import { isDownloadable, projectFileIcon, projectFileSubtitle } from "../../utils/project-files";
import LocalFileActions, { LocalFileProgress } from "../local-file-actions";

export type ProjectFileRowProps = {
  file: ProjectFile;
  local: LocalFileStatus;
  /** Opens a folder, or a file's text. */
  onOpen: () => void;
  onDownload: () => void;
  onShare: () => void;
  onTaildrop?: () => void;
};

const ProjectFileRow = ({ file, local, onOpen, onDownload, onShare, onTaildrop }: ProjectFileRowProps) =>
  isDownloadable(file) ? (
    <ResourceItem
      icon={projectFileIcon(file)}
      title={file.name}
      subtitle={projectFileSubtitle(file)}
      onPress={onOpen}
      footer={<LocalFileActions fileName={file.name} status={local} onDownload={onDownload} onShare={onShare} onTaildrop={onTaildrop} />}
    >
      <LocalFileProgress fileName={file.name} status={local} />
    </ResourceItem>
  ) : (
    <Row
      icon={projectFileIcon(file)}
      title={file.name}
      subtitle={projectFileSubtitle(file) || undefined}
      chevron={file.kind === "dir"}
      onPress={file.kind === "dir" ? onOpen : undefined}
    />
  );

export default ProjectFileRow;
