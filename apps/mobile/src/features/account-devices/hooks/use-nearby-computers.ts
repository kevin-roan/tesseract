import { useCallback, useEffect, useMemo, useRef } from "react";

import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { unsavedRows, type ComputerRow } from "../utils/view";
import { useComputers } from "./use-computers";

/** Computers to connect from the machine sheet. `onConnected` is skipped when the sheet went away in the meantime. */
export function useNearbyComputers(onConnected: (sandboxId: string) => void) {
  const { rows, connect, running, loading } = useComputers();
  const sandboxes = useSandboxStore((state) => state.sandboxes);
  const nearby = useMemo(() => unsavedRows(rows, sandboxes), [rows, sandboxes]);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const press = useCallback(
    async ({ computer }: ComputerRow) => {
      const outcome = await connect(computer, { activate: false });
      if (outcome && mounted.current) onConnected(outcome.sandbox.id);
    },
    [connect, onConnected],
  );

  const searching = running && loading;
  return { visible: searching || nearby.length > 0, loading: searching, rows: nearby, press };
}
