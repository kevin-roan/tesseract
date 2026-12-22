import type { DesktopPolicy } from "@tesseract/protocol";
import { useCallback } from "react";
import { useLoadedSettings, useUpdateSettings } from "../../../app/settings";
import { errorMessage } from "../../../components/FormDialog";
import { useRemoteDesktop } from "../../../features/remote-desktop/hooks/use-remote-desktop";
import { usePreferencesToast } from "../shared/use-preferences-toast";
import { REMOTE_DESKTOP_LABELS } from "./labels";

export function useRemoteDesktopPreferences() {
  const { state, refresh, openPermission } = useRemoteDesktop();
  const settings = useLoadedSettings();
  const { mutate, isPending } = useUpdateSettings();
  const toast = usePreferencesToast();
  const setPolicy = useCallback(
    (remoteDesktopPolicy: DesktopPolicy) =>
      mutate({ remoteDesktopPolicy }, { onError: (error) => toast(REMOTE_DESKTOP_LABELS.saveFailed(errorMessage(error)), true) }),
    [mutate, toast],
  );
  return { state, policy: settings?.remoteDesktopPolicy ?? null, busy: isPending || !settings, setPolicy, refresh, openPermission };
}
