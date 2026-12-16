import { DownloadSimpleIcon, PackageIcon } from "phosphor-react-native";
import type { Artifact } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import ResourceItem from "@/features/sandbox/components/resource-item";

import { artifactMeta, artifactSubtitle } from "../../utils/describe";

export type ArtifactCardProps = {
  artifact: Artifact;
  onDownload: () => void;
  downloading?: boolean;
};

const ArtifactCard = ({ artifact, onDownload, downloading = false }: ArtifactCardProps) => (
  <ResourceItem
    icon={PackageIcon}
    title={artifact.fileName}
    subtitle={artifactSubtitle(artifact)}
    meta={artifactMeta(artifact)}
    footer={
      <Button
        label="Download"
        icon={DownloadSimpleIcon}
        variant="secondary"
        size="sm"
        loading={downloading}
        onPress={onDownload}
        accessibilityLabel={`Download ${artifact.fileName}`}
      />
    }
  />
);

export default ArtifactCard;
