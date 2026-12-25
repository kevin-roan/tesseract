import { AGENT_RUN_SEARCH_LIMITS } from "@tesseract/protocol";
import { useMemo } from "react";
import { nowSeconds } from "../../features/agents/format";
import { useForkLookup } from "../../features/agents/hooks/use-fork-lookup";
import { projectNames } from "../../features/agents/model";
import { useWorkspaceProjects } from "../../features/projects/hooks/use-workspace";
import { useDebouncedValue } from "../../lib/use-debounced-value";
import { useApiQuery } from "../data";
import { useNavigateTo } from "../navigation";
import { useSettings } from "../settings";
import { MESSAGE_SEARCH, MESSAGE_SEARCH_KEY } from "./constants";
import { conversationCommand } from "./conversation-commands";
import { PALETTE_LABELS } from "./labels";
import { wordRanges } from "./model";
import type { PaletteResult } from "./types";

export interface MessageSearch {
  results: PaletteResult[];
  /** What to say while there is nothing to list. */
  status: string | null;
}

const NO_RESULTS: PaletteResult[] = [];

export function useMessageSearch(enabled: boolean, query: string): MessageSearch {
  const text = query.trim().slice(0, AGENT_RUN_SEARCH_LIMITS.queryLength);
  const settled = useDebouncedValue(text, MESSAGE_SEARCH.debounceMs);
  const longEnough = text.length >= AGENT_RUN_SEARCH_LIMITS.minQueryLength;
  const pending = settled !== text;
  const search = useApiQuery(
    MESSAGE_SEARCH_KEY(settled),
    (client, signal) => client.searchAgentRuns({ q: settled, limit: MESSAGE_SEARCH.limit }, { signal }),
    { enabled: enabled && longEnough && !pending, staleTime: MESSAGE_SEARCH.staleMs, retry: false },
  );
  const navigateTo = useNavigateTo();
  const { projects } = useWorkspaceProjects();
  const { claudeChatTitles } = useSettings();
  const forkOf = useForkLookup();
  const matches = enabled && longEnough && !pending ? search.data?.matches : undefined;

  const results = useMemo(() => {
    if (!matches) return NO_RESULTS;
    const names = projectNames(projects);
    const now = nowSeconds();
    return matches.map(({ run, excerpt }) => ({
      command: {
        ...conversationCommand(run, names, now, (runId) => navigateTo("agents", { runId }), claudeChatTitles, forkOf),
        group: PALETTE_LABELS.groups.messages,
        excerpt,
      },
      score: 0,
      ranges: [],
      excerptRanges: wordRanges(excerpt, settled),
    }));
  }, [matches, projects, navigateTo, claudeChatTitles, forkOf, settled]);

  const status = useMemo(() => {
    if (!enabled || text === "") return null;
    if (!longEnough) return PALETTE_LABELS.messagesTooShort(AGENT_RUN_SEARCH_LIMITS.minQueryLength);
    if (matches) return null;
    return search.isError && !pending ? PALETTE_LABELS.messagesFailed : PALETTE_LABELS.messagesSearching;
  }, [enabled, text, longEnough, matches, search.isError, pending]);

  return { results, status };
}
