import type { BuildOutput } from "@tesseract/protocol";

import Text from "@/components/ui/text";
import ResourceItem from "@/features/sandbox/components/resource-item";

import type { LocalFileStatus } from "../../hooks/use-local-downloads";
import { buildOutputFolder, buildOutputIcon, buildOutputMeta, buildOutputSubtitle } from "../../utils/build-outputs";
import LocalFileActions, { LocalFileProgress } from "../local-file-actions";

export type BuildOutputCardProps = {
  output: BuildOutput;
  project: string | null;
  local: LocalFileStatus;
  onDownload: () => void;
  onShare: () => void;
};

const BuildOutputCard = ({ output, project, local, onDownload, onShare }: BuildOutputCardProps) => {

  return (
      <ResourceItem
        icon={buildOutputIcon(output.platform)}
        title={output.fileName}
        subtitle={buildOutputSubtitle(output, project)}
        meta={buildOutputMeta(output)}
        onPress={local.downloaded || local.progress !== undefined ? undefined : onDownload}
        footer={<LocalFileActions fileName={output.fileName} status={local} onDownload={onDownload} onShare={onShare} />}
      >
        <Text variant="caption" color="textSecondary" numberOfLines={2}>
          {buildOutputFolder(output)}
        </Text>
        <LocalFileProgress fileName={output.fileName} status={local} />
      </ResourceItem>
  );
};

export default BuildOutputCard;
