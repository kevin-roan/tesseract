import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import type { AppSettings } from "../../../../../shared/contracts/app";
import { DEFAULT_SETTINGS } from "../../../../../shared/defaults";
import { DATA_KEYS } from "../../../../app/data";
import { useLoadedSettings, useUpdateSettings } from "../../../../app/settings";
import { usePreferencesToast } from "../../shared/use-preferences-toast";

export type SettingsEdit = (current: AppSettings) => Partial<AppSettings>;

/** Shows edits at once and saves them one after another, each built on the ones before it. */
export function useSettingsEdits(failureMessage: string) {
  const queryClient = useQueryClient();
  const loaded = useLoadedSettings();
  const { mutateAsync } = useUpdateSettings();
  const toast = usePreferencesToast();
  const queue = useRef({ waiting: 0, patch: {} as Partial<AppSettings>, last: Promise.resolve() });
  const [draft, setDraft] = useState<Partial<AppSettings>>({});

  const edit = useCallback(
    (change: SettingsEdit) => {
      const pending = queue.current;
      const saved = queryClient.getQueryData<AppSettings>(DATA_KEYS.settings) ?? DEFAULT_SETTINGS;
      const patch = change({ ...saved, ...pending.patch });
      pending.patch = { ...pending.patch, ...patch };
      pending.waiting += 1;
      setDraft(pending.patch);
      pending.last = pending.last.then(async () => {
        try {
          await mutateAsync(patch);
        } catch {
          toast(failureMessage, true);
        }
        pending.waiting -= 1;
        if (pending.waiting > 0) return;
        pending.patch = {};
        setDraft(pending.patch);
      });
    },
    [failureMessage, mutateAsync, queryClient, toast],
  );

  const settings = useMemo(() => loaded && { ...loaded, ...draft }, [loaded, draft]);
  return { settings, edit };
}
