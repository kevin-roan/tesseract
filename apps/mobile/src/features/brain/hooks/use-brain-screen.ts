import { useMemo, useState } from "react";
import { PlusIcon } from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import { AGE_REFRESH_MS } from "@/features/chats/utils/constants";
import { useProjectLabel } from "@/features/sandbox/hooks/use-project-names";
import { useSandboxRefresh } from "@/features/sandbox/hooks/use-sandbox-refresh";
import { describeError } from "@/features/sandbox/utils/errors";
import { useNow } from "@/hooks/use-now";

import { BRAIN_COPY } from "../utils/content";
import { groupContexts, isNotFound, searchContexts } from "../utils/contexts";
import { useBrainNavigation } from "./use-brain-navigation";
import { useBrainContexts } from "./use-brain-queries";

/** Every context on the computer, by project. */
export function useBrainScreen() {
  const nav = useBrainNavigation();
  const projectName = useProjectLabel();
  const { data, error, isLoading, refetch } = useBrainContexts();
  const { refreshing, refresh } = useSandboxRefresh();
  const [query, setQuery] = useState("");
  const now = useNow(true, AGE_REFRESH_MS);
  const sections = useMemo(() => groupContexts(searchContexts(data ?? [], query, projectName), projectName), [data, query, projectName]);
  const unsupported = !data && isNotFound(error);

  const headerActions = useMemo<HeaderAction[]>(
    () => (unsupported ? [] : [{ id: "create", icon: PlusIcon, label: BRAIN_COPY.create, onPress: nav.create }]),
    [unsupported, nav],
  );

  return {
    nav,
    sections,
    now,
    query,
    setQuery,
    hasContexts: (data?.length ?? 0) > 0,
    loading: isLoading,
    unsupported,
    error: error && !data ? describeError(error) : null,
    retry: () => void refetch(),
    headerActions,
    refreshing,
    refresh,
  };
}
