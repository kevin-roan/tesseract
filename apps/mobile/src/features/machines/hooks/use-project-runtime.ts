import { useCallback } from "react";

import { useSyncChanges } from "@/features/sandbox/hooks/use-sandbox-queries";

import { RUNTIME_MODE_COPY } from "../utils/content";
import type { RuntimeMode } from "../utils/runtime-mode";
import { useMachineSides } from "./use-machine-sides";

export type ProjectRuntime = {
  mode: RuntimeMode;
  sides: Record<RuntimeMode, boolean>;
  unsynced: number;
  note: string | null;
  select: (mode: RuntimeMode) => void;
};

/** Sandbox / Host for one project on a computer that has both. Null on a computer with one side. */
export function useProjectRuntime(projectId: string): ProjectRuntime | null {
  const machine = useMachineSides();
  const { switchProject } = machine;
  const sides = machine.sidesOf(projectId);
  const unsynced = useSyncChanges(machine.mode === "sandbox" ? projectId : "").data?.changes.length ?? 0;
  const select = useCallback(
    (mode: RuntimeMode) => {
      if (sides[mode]) switchProject(projectId, mode);
    },
    [sides, switchProject, projectId],
  );
  if (!machine.mode) return null;
  const missing = (["sandbox", "host"] as const).find((side) => !sides[side]);
  return { mode: machine.mode, sides, unsynced, note: missing ? RUNTIME_MODE_COPY.missing(RUNTIME_MODE_COPY[missing]) : null, select };
}
