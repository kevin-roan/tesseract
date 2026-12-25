import type { Artifact } from "@tesseract/protocol";
import { RecordRow } from "../../components/RecordRow";
import { TintMark } from "../../components/TintMark";
import { artifactMeta, artifactNote, fileMark, sourceBadge } from "../../features/files/model";
import { useArtifactRowActions } from "../../features/files/hooks/use-row-actions";
import type { FileActions } from "../../features/files/hooks/use-file-actions";
import { ARTIFACT_LABELS } from "../../features/files/labels";
import styles from "./FilesPage.module.css";

export interface ArtifactRowProps {
  artifact: Artifact;
  actions: FileActions;
}

export function ArtifactRow({ artifact, actions }: ArtifactRowProps) {
  const downloading = artifact.id in actions.downloads;
  const badge = sourceBadge(artifact);
  return (
    <RecordRow
      title={artifact.fileName}
      subtitle={artifactNote(artifact)}
      leading={<TintMark {...fileMark(artifact.fileName)} />}
      progress={downloading ? (actions.downloads[artifact.id] ?? null) : undefined}
      progressLabel={ARTIFACT_LABELS.progress}
      className={styles.fileRow}
      meta={artifactMeta(artifact)}
      status={badge ? { label: badge.label, tone: badge.tone } : null}
      actions={useArtifactRowActions(artifact, actions, downloading)}
    />
  );
}
