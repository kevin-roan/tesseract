import type { BrainContextDetail } from "@tesseract/protocol";
import { useMemo, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { useNavigateTo } from "../../../app/navigation";
import { BRAIN_GENERAL_KEY, BRAIN_NEW_SUBROUTE, EMPTY_BRAIN_FORM } from "../constants";
import { editKey, useBrainEdits } from "../edits-store";
import { BRAIN_LABELS } from "../labels";
import { conflictingFields, editedForm, formOf, isDirty, isNotFound, isValidForm, updateBody, withoutFields } from "../model";
import type { BrainEditorTab, BrainForm } from "../types";
import { useBrainCache } from "./use-brain-cache";
import { useBrainProjects } from "./use-brain-projects";

export interface BrainEditorOptions {
  /** The context being edited; null for a new one. */
  id: string | null;
  saved: BrainContextDetail | null;
  onClose(): void;
}

export function useBrainEditor({ id, saved, onClose }: BrainEditorOptions) {
  const client = useApiClient();
  const cache = useBrainCache();
  const navigateTo = useNavigateTo();
  const { projects } = useBrainProjects();
  const key = editKey(client?.baseUrl ?? "", id ?? BRAIN_NEW_SUBROUTE);
  const edit = useBrainEdits((state) => state.edits[key]);
  const { begin, change, drop } = useBrainEdits.getState();
  const [tab, setTab] = useState<BrainEditorTab>("write");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);

  const savedForm = saved ? formOf(saved) : (edit?.base ?? EMPTY_BRAIN_FORM);
  const form = edit ? editedForm(savedForm, edit) : savedForm;
  const conflicts = edit && saved ? conflictingFields(savedForm, edit) : [];
  const locked = saved?.state === "writing";
  const dirty = isDirty(edit);

  const options = useMemo(
    () => [{ id: BRAIN_GENERAL_KEY, label: BRAIN_LABELS.general }, ...projects.map((project) => ({ id: project.id, label: project.name })).sort((a, b) => a.label.localeCompare(b.label))],
    [projects],
  );

  const start = () => {
    if (!edit) begin(key, savedForm);
  };

  const set = (changes: Partial<BrainForm>) => {
    setError(null);
    if (edit) change(key, changes);
    else begin(key, savedForm, changes);
  };

  const close = () => {
    drop(key);
    setError(null);
    onClose();
  };

  const create = async () => {
    if (!client) return;
    const context = await client.createBrainContext({ title: form.title.trim() || savedForm.title, content: form.content.trim(), projectId: form.projectId });
    cache.upsert(context);
    drop(key);
    navigateTo("brain", undefined, context.id);
  };

  const update = async () => {
    if (!client || !id || !saved || !edit) return;
    const latest = await client.getBrainContext(id);
    const unseen = conflictingFields(latest, edit).some((field) => latest[field] !== saved[field]);
    if (unseen || latest.state === "writing") {
      cache.upsertDetail(latest);
      return;
    }
    const body = updateBody(latest, edit);
    const result = body ? await client.updateBrainContext(id, body) : latest;
    cache.upsertDetail(result);
    close();
  };

  const canSave = client !== null && !saving && !locked && isValidForm(form);
  const send = async (request: () => Promise<void>) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await request();
    } catch (failure) {
      if (id && isNotFound(failure)) cache.remove(id);
      else setError(describeError(failure));
    } finally {
      setSaving(false);
    }
  };

  return {
    editing: edit !== undefined,
    form,
    set,
    options,
    tab,
    setTab,
    dirty,
    locked,
    saving,
    error,
    canSave,
    conflict: conflicts.length > 0 && !locked,
    start,
    save: () => {
      if (canSave) void send(id ? update : create);
    },
    useSaved: () => edit && begin(key, savedForm, withoutFields(edit.changes, conflicts)),
    cancel: () => (dirty ? setDiscarding(true) : close()),
    discard: { open: discarding, confirm: close, close: () => setDiscarding(false) },
    /** What was being written to a context that is gone, kept as a new one. */
    keep: edit && dirty && form.content.trim() !== "" ? () => void send(create) : null,
  };
}

export type BrainEditorModel = ReturnType<typeof useBrainEditor>;
