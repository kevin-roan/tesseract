import { useCallback, useMemo } from "react";

import { useIslandState } from "@/features/island/hooks/use-island-state";
import { useNow } from "@/features/island/hooks/use-now";
import { islandItems, itemHeadline } from "@/features/island/utils/format";
import { commandTarget, isBuildCommand } from "@/features/island/utils/state";
import { useBuilds, useProcesses } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useCancelAgentRun, useCancelBuild, useStopProcess } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { openMainApp } from "@/modules/tesseract-island";

import type { FloatingHost } from "../types";
import { commandLink } from "../utils/links";

type LiveTasksOptions = {
  host: FloatingHost;
  onOpenRun: (id: string) => void;
  /** Called once a command's output opened on the screen underneath. */
  onLeave: () => void;
};

/** Everything running on the computer, with a way to stop it and to open its chat or output. */
export function useLiveTasks({ host, onOpenRun, onLeave }: LiveTasksOptions) {
  const state = useIslandState();
  const builds = useBuilds();
  const processes = useProcesses();
  const nav = useSandboxNavigation();
  const cancelRun = useCancelAgentRun();
  const cancelBuild = useCancelBuild();
  const stopProcess = useStopProcess();
  const items = useMemo(() => islandItems(state), [state]);
  const now = useNow(items.some((item) => item.startedAt !== null));

  const { mutate: cancelRunMutate } = cancelRun;
  const { mutate: cancelBuildMutate } = cancelBuild;
  const { mutate: stopProcessMutate } = stopProcess;
  const stop = useCallback(
    (id: string) => {
      const kind = items.find((item) => item.id === id)?.kind;
      if (kind !== "command") cancelRunMutate(id);
      else if (isBuildCommand(id, builds.data)) cancelBuildMutate(id);
      else stopProcessMutate(id);
    },
    [items, builds.data, cancelRunMutate, cancelBuildMutate, stopProcessMutate],
  );
  const stopping = [cancelRun, cancelBuild, stopProcess].flatMap(({ isPending, variables }) => (isPending && variables ? [variables] : []));

  const open = useCallback(
    (id: string, kind: "run" | "command") => {
      if (kind === "run") return onOpenRun(id);
      const target = commandTarget(id, builds.data, processes.data);
      if (!target) return;
      if (host === "window") void openMainApp(commandLink(target));
      else if (target.kind === "build") nav.build(target.id);
      else nav.project(target.projectId, target.id);
      onLeave();
    },
    [host, nav, builds.data, processes.data, onOpenRun, onLeave],
  );

  return {
    tasks: items.map((item) => ({ ...item, headline: itemHeadline(item, now), stopping: stopping.includes(item.id) })),
    stop,
    open,
  };
}

export type LiveTask = ReturnType<typeof useLiveTasks>["tasks"][number];
