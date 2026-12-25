import type { Project } from "@tesseract/protocol";
import { useCallback } from "react";
import { describeError, useConnectionClient } from "../../../app/connection";
import { showToast } from "../../../components/Toast";
import { HIDE_LABELS } from "../labels";
import { useWorkspaceActions } from "./use-workspace";

export function useHideProject() {
  const client = useConnectionClient();
  const { upsertProject } = useWorkspaceActions();

  return useCallback(
    async (project: Pick<Project, "id" | "name">, hidden: boolean): Promise<void> => {
      if (!client) return;
      const name = project.name || project.id;
      const save = async (next: boolean): Promise<boolean> => {
        try {
          upsertProject(await client.setProjectHidden(project.id, { hidden: next }));
          return true;
        } catch (error) {
          const failed = next ? HIDE_LABELS.hideFailed : HIDE_LABELS.showFailed;
          showToast(failed(name, describeError(error)), { tone: "danger" });
          return false;
        }
      };
      if (!(await save(hidden))) return;
      showToast(hidden ? HIDE_LABELS.hidden(name) : HIDE_LABELS.shown(name), {
        action: { label: HIDE_LABELS.undo, run: () => void save(!hidden) },
      });
    },
    [client, upsertProject],
  );
}
