import { useCallback } from "react";
import { router } from "expo-router";

import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import type { ComputerRow } from "../utils/view";
import { useComputers } from "./use-computers";

/** "Your computers": rows plus what tapping each does (open a saved one, connect or retry the others). */
export function useYourComputers() {
  const computers = useComputers();
  const { connect } = computers;

  const press = useCallback(
    (row: ComputerRow) => {
      if (row.sandboxId) {
        useSandboxStore.getState().setActive(row.sandboxId);
        if (router.canGoBack()) router.dismissTo("/");
        else router.replace("/");
        return;
      }
      if (row.actionLabel) void connect(row.computer);
    },
    [connect],
  );

  return {
    signedIn: computers.signedIn,
    mode: computers.mode,
    running: computers.running,
    rows: computers.rows,
    loading: computers.loading,
    searching: computers.searching,
    error: computers.error,
    refresh: computers.refresh,
    press,
  };
}

export type YourComputersState = ReturnType<typeof useYourComputers>;
