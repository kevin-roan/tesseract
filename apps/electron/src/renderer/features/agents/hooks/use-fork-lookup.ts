import { useMemo } from "react";
import { useSettings } from "../../../app/settings";
import { useWorkspaceRuns } from "../../projects/hooks/use-workspace";
import { forkLookup, type ForkLookup } from "../model";

export function useForkLookup(): ForkLookup {
  const runs = useWorkspaceRuns();
  const { claudeChatTitles } = useSettings();
  return useMemo(() => forkLookup(runs, claudeChatTitles), [runs, claudeChatTitles]);
}
