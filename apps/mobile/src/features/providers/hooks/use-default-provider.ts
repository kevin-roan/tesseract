import { useCallback, useMemo, useState } from "react";
import type { ProviderSettings } from "@tesseract/protocol";

import { useSetDefaultProvider } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { describeError } from "@/features/sandbox/utils/errors";

import { defaultRows, pickedDefault, type DefaultField } from "../utils/defaults";

/** Provider, model and effort new chats start with, and the menu that changes one of them. */
export function useDefaultProvider(settings: ProviderSettings | undefined) {
  const { mutate, isPending, error } = useSetDefaultProvider();
  const [field, setField] = useState<DefaultField>("provider");
  const [visible, setVisible] = useState(false);
  const rows = useMemo(() => (settings ? defaultRows(settings) : []), [settings]);
  const shown = rows.find((row) => row.id === field);

  const open = useCallback((next: DefaultField) => {
    setField(next);
    setVisible(true);
  }, []);
  const select = useCallback(
    (id: string) => {
      const next = settings && !isPending ? pickedDefault(settings, field, id) : null;
      if (next) mutate(next);
    },
    [settings, isPending, field, mutate],
  );
  const close = useCallback(() => setVisible(false), []);

  return {
    rows,
    open,
    pending: isPending,
    error: error ? describeError(error) : null,
    menu: { visible, title: shown?.label, items: shown?.options ?? [], onSelect: select, onClose: close },
  };
}
