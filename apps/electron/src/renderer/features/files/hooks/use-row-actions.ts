import type { Artifact, BuildOutput } from "@tesseract/protocol";
import { useMemo } from "react";
import type { ReceivedFile } from "../../../../shared/contracts/tailnet";
import type { RowAction } from "../../../components/RecordRow";
import { ARTIFACT_LABELS, RECEIVED_LABELS } from "../labels";
import type { FileActions } from "./use-file-actions";
import type { ReceivedFiles } from "./use-received-files";

export function useArtifactRowActions(artifact: Artifact, actions: FileActions, downloading: boolean): RowAction[] {
  const { save, openLink, requestSend, requestDelete, canSend } = actions;
  return useMemo(() => {
    const list: RowAction[] = [
      { id: "save", icon: "save", label: ARTIFACT_LABELS.save, onActivate: () => save(artifact), sensitive: !downloading },
      { id: "open", icon: "external", label: ARTIFACT_LABELS.open, onActivate: () => openLink(artifact) },
    ];
    if (canSend) list.push({ id: "send", icon: "send", label: ARTIFACT_LABELS.send, onActivate: () => requestSend(artifact) });
    list.push({ id: "delete", icon: "delete", label: ARTIFACT_LABELS.delete, onActivate: () => requestDelete(artifact), destructive: true });
    return list;
  }, [artifact, downloading, canSend, save, openLink, requestSend, requestDelete]);
}

export function useOutputRowActions(output: BuildOutput, actions: FileActions, downloading: boolean): RowAction[] {
  const { saveOutput, openOutputLink } = actions;
  return useMemo(
    () => [
      { id: "save", icon: "save", label: ARTIFACT_LABELS.save, onActivate: () => saveOutput(output), sensitive: !downloading },
      { id: "open", icon: "external", label: ARTIFACT_LABELS.open, onActivate: () => openOutputLink(output) },
    ],
    [output, downloading, saveOutput, openOutputLink],
  );
}

export function useReceivedRowActions(file: ReceivedFile, { open, reveal }: ReceivedFiles): RowAction[] {
  return useMemo(
    () => [
      { id: "open", icon: "external", label: RECEIVED_LABELS.open, onActivate: () => open(file) },
      { id: "reveal", icon: "folder", label: RECEIVED_LABELS.reveal, onActivate: () => reveal(file) },
    ],
    [file, open, reveal],
  );
}
