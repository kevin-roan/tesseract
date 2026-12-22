import { keepPreviousData } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useApiQuery } from "../../../app/data";
import type { FileMentions } from "../../../components/Composer";
import { useDebouncedValue } from "../../../lib/use-debounced-value";
import { AGENTS_QUERY_KEYS, FILE_MENTIONS } from "../constants";
import { FILE_MENTION_LABELS } from "../labels";

const NO_PATHS: readonly string[] = [];

export function useFileMentions(projectId?: string | null): FileMentions {
  const [query, search] = useState<string | null>(null);
  const settled = useDebouncedValue(query, FILE_MENTIONS.debounceMs);
  const project = projectId || null;
  const result = useApiQuery(
    AGENTS_QUERY_KEYS.fileMentions(project ?? "", settled ?? ""),
    (client, signal) => client.searchProjectFiles(project ?? "", { q: settled ?? "", limit: FILE_MENTIONS.limit }, { signal }),
    { enabled: project !== null && query !== null && settled !== null, staleTime: FILE_MENTIONS.staleMs, retry: false, placeholderData: keepPreviousData },
  );
  const found = project !== null && result.data?.projectId === project ? result.data.paths : null;
  const pending = settled !== query || result.isPlaceholderData;

  return useMemo(() => {
    const needle = (query ?? "").toLowerCase();
    // Results of the previous query stay up while the next ones load, as far as they still match.
    const paths = pending ? (found ?? NO_PATHS).filter((path) => path.toLowerCase().includes(needle)) : (found ?? NO_PATHS);
    const message =
      project === null
        ? FILE_MENTION_LABELS.noProject
        : result.isError
          ? FILE_MENTION_LABELS.failed
          : !pending && needle === "" && found?.length === 0
            ? FILE_MENTION_LABELS.empty
            : null;
    return { paths, message, search };
  }, [project, found, pending, query, result.isError]);
}
