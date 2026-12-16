import type { Project } from "@tesseract/protocol";
import { useCallback, useState } from "react";
import { describeError, useConnectionClient } from "../../../app/connection";
import { showToast } from "../../../components/Toast";
import { REMOVE_LABELS } from "../labels";
import { removalPrompt } from "../model";
import type { RemovalPrompt } from "../types";
import { useWorkspaceActions } from "./use-workspace";

const projectName = (project: Project) => project.name || project.id;

/** `start()` removes `project`; `start(other)` removes another one (the sidebar menu). */
export function useRemoveProject(project: Project | null, onRemoved: (project: Project) => void) {
  const client = useConnectionClient();
  const workspace = useWorkspaceActions();
  const [prompt, setPrompt] = useState<RemovalPrompt | null>(null);
  const [target, setTarget] = useState<Project | null>(null);
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);

  const start = useCallback(
    async (other?: Project) => {
      const subject = other ?? project;
      if (!subject || !client || checking) return;
      const name = projectName(subject);
      setTarget(subject);
      if (subject.runtime === "host") {
        setPrompt({ heading: REMOVE_LABELS.unlinkHeading(name), body: REMOVE_LABELS.unlinkBody(subject.path), confirm: REMOVE_LABELS.unlink, force: false });
        setOpen(true);
        return;
      }
      setChecking(true);
      try {
        const sync = await client.syncChanges(subject.id);
        setPrompt(removalPrompt(name, sync));
        setOpen(true);
      } catch (error) {
        showToast(REMOVE_LABELS.failed(name, describeError(error)));
      } finally {
        setChecking(false);
      }
    },
    [project, client, checking],
  );

  const confirm = useCallback(async () => {
    if (!target || !client || !prompt) return;
    const name = projectName(target);
    const force = prompt.force;
    try {
      await client.deleteProject(target.id, force ? { force: true } : undefined);
      workspace.removeProject(target.id);
      showToast(target.runtime === "host" ? REMOVE_LABELS.unlinked(name) : REMOVE_LABELS.deleted(name));
      onRemoved(target);
    } catch (error) {
      showToast(REMOVE_LABELS.failed(name, describeError(error)));
    }
  }, [target, client, prompt, workspace, onRemoved]);

  const cancel = useCallback(() => setOpen(false), []);

  return { prompt, open, checking, start, confirm, cancel };
}
