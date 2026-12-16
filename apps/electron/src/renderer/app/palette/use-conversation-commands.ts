import { useMemo } from "react";
import { nowSeconds } from "../../features/agents/format";
import { projectNames } from "../../features/agents/model";
import { useWorkspaceProjects, useWorkspaceRuns } from "../../features/projects/hooks/use-workspace";
import { useNavigateTo } from "../navigation";
import { conversationCommands } from "./conversation-commands";
import type { PaletteCommand } from "./types";

export function useConversationCommands(enabled: boolean): PaletteCommand[] {
  const navigateTo = useNavigateTo();
  const runs = useWorkspaceRuns();
  const { projects } = useWorkspaceProjects();
  return useMemo(
    () => (enabled ? conversationCommands(runs, projectNames(projects), nowSeconds(), (runId) => navigateTo("agents", { runId })) : []),
    [enabled, runs, projects, navigateTo],
  );
}
