import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { AppSettings } from "../../shared/contracts/app";
import { DEFAULT_SETTINGS } from "../../shared/defaults";
import { ipc } from "../lib/ipc";
import { DATA_KEYS } from "./data";

function useSettingsQuery() {
  const queryClient = useQueryClient();
  useEffect(() => ipc.app.on("settings", (settings) => queryClient.setQueryData(DATA_KEYS.settings, settings)), [queryClient]);
  return useQuery({ queryKey: DATA_KEYS.settings, queryFn: () => ipc.app.settings(), staleTime: Infinity });
}

export function useSettings(): AppSettings {
  return useSettingsQuery().data ?? DEFAULT_SETTINGS;
}

export function useLoadedSettings(): AppSettings | null {
  return useSettingsQuery().data ?? null;
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<AppSettings>) => ipc.app.updateSettings(patch),
    onSuccess: (settings) => queryClient.setQueryData(DATA_KEYS.settings, settings),
  });
}
