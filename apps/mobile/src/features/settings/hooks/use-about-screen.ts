import { useMemo } from "react";

import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";

import { appRows, developerLinks, updateRows, updateStatusText } from "../utils/about";
import { useAppInfo } from "./use-app-info";
import { useAppUpdates } from "./use-app-updates";
import { useDeviceLogs } from "./use-device-logs";

export function useAboutScreen() {
  const nav = useSandboxNavigation();
  const info = useAppInfo();
  const updates = useAppUpdates();
  const logs = useDeviceLogs(info);
  const { status } = updates;

  const rows = useMemo(() => ({ app: appRows(info), updates: updateRows(info) }), [info]);
  const developer = useMemo(() => developerLinks(), []);

  return {
    back: nav.back,
    appRows: rows.app,
    updateRows: rows.updates,
    developer,
    logs,
    updates: {
      enabled: status.enabled,
      statusText: updateStatusText(status),
      busy: status.checking || status.downloading,
      pending: status.pending,
      checkError: status.checkError,
      downloadError: status.downloadError,
      emergencyReason: updates.emergencyReason,
      check: updates.check,
      restart: updates.restart,
    },
  };
}
