import { useCallback, useMemo, useState } from "react";
import { useParams } from "react-router";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { useNavigateTo, usePageParams } from "../../../app/navigation";
import { BRAIN_NEW_SUBROUTE } from "../constants";
import { editKey, useBrainEdits } from "../edits-store";
import { groupContexts, isDirty, searchContexts } from "../model";
import { useBrainCommands } from "./use-brain-commands";
import { useBrainContexts } from "./use-brain-contexts";
import { useBrainProjects } from "./use-brain-projects";

interface BrainParams {
  contextId?: string;
  create?: boolean;
}

/** What the page shows: the list, a new context, or the one with this id. */
export function useBrainRoute(): string | null {
  const sub = useParams()["*"] ?? "";
  const { params } = usePageParams<BrainParams>();
  if (sub) return sub;
  return params?.create ? BRAIN_NEW_SUBROUTE : (params?.contextId ?? null);
}

export function useBrainList() {
  const navigateTo = useNavigateTo();
  const baseUrl = useApiClient()?.baseUrl ?? "";
  const { contexts, error, outdated, refresh } = useBrainContexts();
  const { names } = useBrainProjects();
  const commands = useBrainCommands();
  const edits = useBrainEdits((state) => state.edits);
  const [query, setQuery] = useState("");
  const groups = useMemo(() => groupContexts(searchContexts(contexts ?? [], query, names), names), [contexts, query, names]);
  const status = outdated ? ("outdated" as const) : contexts ? (contexts.length > 0 ? ("content" as const) : ("empty" as const)) : error ? ("error" as const) : ("loading" as const);

  return {
    status,
    error: error ? describeError(error) : null,
    refresh,
    groups,
    query,
    setQuery,
    commands,
    unsaved: (id: string) => isDirty(edits[editKey(baseUrl, id)]),
    open: useCallback((id: string) => navigateTo("brain", undefined, id), [navigateTo]),
    create: useCallback(() => navigateTo("brain", undefined, BRAIN_NEW_SUBROUTE), [navigateTo]),
  };
}

export type BrainListModel = ReturnType<typeof useBrainList>;
