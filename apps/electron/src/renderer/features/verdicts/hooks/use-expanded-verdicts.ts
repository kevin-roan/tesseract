import { useCallback, useState } from "react";

export function useExpandedVerdicts() {
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set());

  const expand = useCallback((id: string) => setExpandedIds((current) => new Set(current).add(id)), []);
  const toggleExpanded = useCallback(
    (id: string) =>
      setExpandedIds((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );

  return { expandedIds, expand, toggleExpanded };
}
