import type { Project } from "@tesseract/protocol";
import { useCallback, useState } from "react";
import { describeError, useConnectionClient } from "../../../app/connection";
import { showToast } from "../../../components/Toast";
import { COLOR_LABELS } from "../labels";
import { useWorkspaceActions } from "./use-workspace";

export function useSetProjectColor(onUpdated?: (project: Project) => void) {
  const client = useConnectionClient();
  const { upsertProject } = useWorkspaceActions();
  const [busy, setBusy] = useState(false);

  const setColor = useCallback(
    async (project: Pick<Project, "id" | "name" | "color">, color: string | null): Promise<boolean> => {
      if (!client || busy || (project.color ?? null) === color) return false;
      setBusy(true);
      try {
        const updated = await client.setProjectColor(project.id, { color });
        upsertProject(updated);
        onUpdated?.(updated);
        return true;
      } catch (error) {
        const name = project.name || project.id;
        showToast(COLOR_LABELS.failed(name, describeError(error)), { tone: "danger" });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, client, onUpdated, upsertProject],
  );

  return { setColor, busy };
}
