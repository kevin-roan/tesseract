import { useCallback } from "react";
import { useSettings, useUpdateSettings } from "../../../app/settings";

export function useChatTitles() {
  const { claudeChatTitles } = useSettings();
  const update = useUpdateSettings();
  const setEnabled = useCallback((enabled: boolean) => update.mutate({ claudeChatTitles: enabled }), [update]);
  const pending = update.isPending ? update.variables?.claudeChatTitles : undefined;
  return { enabled: pending ?? claudeChatTitles, setEnabled };
}
