import { useCallback, useMemo, useState } from "react";

import { DIFF_COPY } from "../utils/content";
import { diffRows, parsePatch } from "../utils/parse-patch";

/** A unified patch as collapsible per-file rows for `DiffView`. */
export function usePatchRows(patch: string | undefined) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const files = useMemo(() => parsePatch(patch ?? ""), [patch]);
  const rows = useMemo(() => diffRows(files, collapsed), [files, collapsed]);
  const summary = useMemo(() => {
    if (files.length === 0) return undefined;
    const added = files.reduce((sum, file) => sum + file.added, 0);
    const removed = files.reduce((sum, file) => sum + file.removed, 0);
    return DIFF_COPY.summary(files.length, added, removed);
  }, [files]);

  const toggle = useCallback((path: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(path)) next.add(path);
      return next;
    });
  }, []);

  return { fileCount: files.length, rows, summary, toggle };
}
