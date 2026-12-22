import { SHORTCUTS } from "../../../../app/shortcuts";
import { CONFLICT_LABELS } from "../labels";
import type { Conflicts } from "./conflicts";

export function conflictText({ same, overlap }: Conflicts): string | null {
  const titles = (ids: Conflicts["same"]) => ids.map((id) => SHORTCUTS[id].title);
  const parts = [same.length > 0 ? CONFLICT_LABELS.same(titles(same)) : null, overlap.length > 0 ? CONFLICT_LABELS.overlap(titles(overlap)) : null];
  return parts.filter(Boolean).join(". ") || null;
}
