import { useCallback } from "react";
import { describeError } from "../../../app/connection";
import { ipc } from "../../../lib/ipc";
import { usePreferencesToast } from "../shared/use-preferences-toast";
import { PROVIDERS_LABELS } from "./labels";

export function useOpenLink() {
  const toast = usePreferencesToast();
  return useCallback(
    (url: string) => {
      ipc.app.openExternal(url).catch((error: unknown) => toast(PROVIDERS_LABELS.linkFailed(describeError(error)), true));
    },
    [toast],
  );
}
