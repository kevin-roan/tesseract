import type { BrainContextDetail, UpdateBrainContext } from "@tesseract/protocol";

export type BrainFields = Pick<BrainContextDetail, "title" | "projectId" | "content">;
export type BrainField = keyof BrainFields;

/** What the user changed; `base` is what the field held when they began, to notice that it changed elsewhere since. */
export type BrainEdits = { [K in BrainField]?: { value: BrainFields[K]; base: BrainFields[K] } };

export const EMPTY_FIELDS: BrainFields = { title: "", projectId: null, content: "" };

const FIELDS: readonly BrainField[] = ["title", "projectId", "content"];

const normal = (value: string | null) => value?.trim() ?? null;
const same = (a: string | null, b: string | null) => normal(a) === normal(b);

export function editField<K extends BrainField>(edits: BrainEdits, saved: BrainFields, key: K, value: BrainFields[K]): BrainEdits {
  const base = edits[key] ? edits[key].base : saved[key];
  return { ...edits, [key]: { value, base } };
}

/** The user's changes on top of the newest saved version. */
export function draftFields(edits: BrainEdits, saved: BrainFields): BrainFields {
  return {
    title: edits.title ? edits.title.value : saved.title,
    projectId: edits.projectId ? edits.projectId.value : saved.projectId,
    content: edits.content ? edits.content.value : saved.content,
  };
}

const changedKeys = (edits: BrainEdits, saved: BrainFields): BrainField[] =>
  FIELDS.filter((key) => edits[key] !== undefined && !same(edits[key].value, saved[key]));

export const isDirty = (edits: BrainEdits, saved: BrainFields): boolean => changedKeys(edits, saved).length > 0;

/** Fields the user changed that were also changed elsewhere, to something else. */
export const conflictingFields = (edits: BrainEdits, saved: BrainFields): BrainField[] =>
  changedKeys(edits, saved).filter((key) => !same(edits[key]!.base, saved[key]));

export function dropEdits(edits: BrainEdits, keys: readonly BrainField[]): BrainEdits {
  return Object.fromEntries(Object.entries(edits).filter(([key]) => !keys.includes(key as BrainField)));
}

/** Only what the user changed, so a field that changed elsewhere stays as it is there. */
export function changesToSave(edits: BrainEdits, saved: BrainFields): UpdateBrainContext {
  const fields = draftFields(edits, saved);
  return Object.fromEntries(changedKeys(edits, saved).map((key) => [key, normal(fields[key])]));
}

export function isComplete(fields: BrainFields): boolean {
  return fields.title.trim().length > 0 && fields.content.trim().length > 0;
}
