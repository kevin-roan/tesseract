import type { Project } from "@tesseract/protocol";
import { useCallback, useRef, useState } from "react";
import { describeError, useActiveDirect, useConnectionClient, useHostRuntime } from "../../../app/connection";
import { ipc } from "../../../lib/ipc";
import { showToast } from "../../../components/Toast";
import { PROJECTS_ROOT } from "../constants";
import { CREATE_LABELS, CREATE_SOURCE_LABELS, FOLDER_LABELS, VALIDATION_LABELS } from "../labels";
import { cloneOutcome, createLabel, isConflict, locationHint, folderName, hostLocationHint, validateProjectDraft } from "../model";
import { pseudonym } from "../pseudonym";
import type { CloneOutcome, FieldKey, ProjectSource } from "../types";
import { mapErrors, projectErrorMessage } from "../validation";
import { useDraftFields } from "./use-draft-fields";
import { useWorkspaceActions } from "./use-workspace";

export interface CloneJob {
  processId: string;
  project: Project;
  title: string;
  logTitle: string;
}

const EMPTY_DRAFT: Record<FieldKey, string> = { name: "", git_url: "", branch: "", path: "" };

export function useCreateProject(onCreated: (project: Project) => void, onClose: () => void) {
  const client = useConnectionClient();
  const hostRuntime = useHostRuntime();
  const local = useActiveDirect();
  const [source, setSource] = useState<ProjectSource>("folder");
  const workspace = useWorkspaceActions();
  const fields = useDraftFields(EMPTY_DRAFT);
  const [confidential, setConfidential] = useState(false);
  const typedName = useRef("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clone, setClone] = useState<CloneJob | null>(null);
  const [outcome, setOutcome] = useState<CloneOutcome>(() => cloneOutcome(null, false));
  const [finished, setFinished] = useState(false);
  const { setValue, reset: resetFields } = fields;

  const reroll = useCallback(() => {
    setValue("name", pseudonym([...workspace.knownIds(), fields.values.name]));
  }, [setValue, workspace, fields.values.name]);

  const toggleConfidential = useCallback(() => {
    if (confidential) setValue("name", typedName.current);
    else {
      typedName.current = fields.values.name;
      setValue("name", pseudonym([...workspace.knownIds(), fields.values.name]));
    }
    setConfidential(!confidential);
  }, [confidential, fields.values.name, setValue, workspace]);

  const reset = useCallback(() => {
    resetFields(EMPTY_DRAFT);
    setSource("folder");
    setConfidential(false);
    typedName.current = "";
    setBusy(false);
    setError(null);
    setClone(null);
    setFinished(false);
    setOutcome(cloneOutcome(null, false));
  }, [resetFields]);

  const setFolder = useCallback(
    (path: string) => {
      setValue("path", path);
      setValue("name", folderName(path));
    },
    [setValue],
  );

  const pickFolder = useCallback(async () => {
    const path = await ipc.files.pickFolder().catch(() => null);
    if (path) setFolder(path);
  }, [setFolder]);

  const openFolder = useCallback(async () => {
    if (busy || !client) return;
    const path = fields.values.path.trim();
    const error = !path ? FOLDER_LABELS.required : path.startsWith("/") ? null : FOLDER_LABELS.absolute;
    setError(null);
    if (error) return fields.fail({ path: error });
    setBusy(true);
    try {
      const { project } = await client.createProject({ name: fields.values.name.trim() || folderName(path), path });
      workspace.upsertProject(project);
      workspace.refresh();
      showToast(FOLDER_LABELS.opened(project.name || project.id));
      onClose();
      onCreated(project);
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setBusy(false);
    }
  }, [busy, client, fields, onClose, onCreated, workspace]);

  const submit = useCallback(async () => {
    if (hostRuntime && source === "folder") return openFolder();
    if (busy || !client) return;
    if (hostRuntime && source === "clone" && !fields.values.git_url.trim()) return fields.fail({ git_url: CREATE_SOURCE_LABELS.gitUrlRequired });
    const creating = hostRuntime && source === "create";
    const result = validateProjectDraft(
      { name: fields.values.name, gitUrl: creating ? "" : fields.values.git_url, branch: creating ? "" : fields.values.branch, confidential },
      workspace.knownIds(),
    );
    setError(null);
    fields.fail(mapErrors(result.errors, (code) => projectErrorMessage(code, result.projectId)));
    if (!result.ok) return;
    setBusy(true);
    try {
      const created = await client.createProject({
        name: result.name,
        ...(result.gitUrl ? { gitUrl: result.gitUrl } : {}),
        ...(result.branch ? { branch: result.branch } : {}),
        ...(result.confidential ? { confidential: true } : {}),
      });
      workspace.upsertProject(created.project);
      workspace.refresh();
      if (!created.processId) {
        showToast(CREATE_LABELS.created(created.project.name || created.project.id));
        onClose();
        onCreated(created.project);
        return;
      }
      setClone({
        processId: created.processId,
        project: created.project,
        title: CREATE_LABELS.cloningTitle(created.project.name || created.project.id),
        logTitle: [result.gitUrl, result.branch].filter(Boolean).join(" "),
      });
    } catch (failure) {
      if (hostRuntime) setError(describeError(failure));
      else if (isConflict(failure)) fields.fail({ name: VALIDATION_LABELS.nameExists(PROJECTS_ROOT, result.projectId ?? "") });
      else setError(describeError(failure));
    } finally {
      setBusy(false);
    }
  }, [busy, client, confidential, fields, hostRuntime, onClose, onCreated, openFolder, source, workspace]);

  const cloneExited = useCallback(
    (code: number | null) => {
      setFinished(true);
      setOutcome(cloneOutcome(code, true));
      workspace.refresh();
    },
    [workspace],
  );

  const close = useCallback(() => {
    if (clone && !finished) showToast(CREATE_LABELS.background);
    onClose();
  }, [clone, finished, onClose]);

  const openCloned = useCallback(() => {
    if (!clone) return;
    onClose();
    onCreated(clone.project);
  }, [clone, onClose, onCreated]);

  return {
    fields,
    confidential,
    toggleConfidential,
    reroll,
    busy,
    error,
    submit,
    reset,
    close,
    clone,
    outcome,
    finished,
    cloneExited,
    openCloned,
    hostRuntime,
    source,
    setSource,
    setFolder,
    pickFolder: local ? () => void pickFolder() : null,
    hint: hostRuntime ? hostLocationHint(fields.values.name) : locationHint(fields.values.name),
    submitLabel: hostRuntime ? CREATE_SOURCE_LABELS[source === "folder" ? "open" : source] : createLabel(fields.values.git_url),
    sourceHint: confidential ? CREATE_LABELS.sourceHintConfidential : CREATE_LABELS.sourceHint,
    openLabel: outcome.tone === "success" ? CREATE_LABELS.openProject : CREATE_LABELS.openAnyway,
  };
}
