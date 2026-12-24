import { useState } from "react";
import { envChanged, envErrors, envInput, envRows, newEnvRow, type EnvRow } from "../env-model";
import type { ProviderGroupProps } from "./types";

export function useEnvEditor({ provider, editor }: ProviderGroupProps) {
  const [checked, setChecked] = useState(false);
  const [addedKey, setAddedKey] = useState<string | null>(null);
  const rows = editor.draft.env ?? envRows(provider);
  const errors = envErrors(provider, rows);
  const dirty = envChanged(provider, editor.draft.env);

  const setRows = (env: readonly EnvRow[]) => editor.edit({ env });

  return {
    rows,
    dirty,
    addedKey,
    errorOf: (key: string) => (checked ? (errors[key] ?? null) : null),
    add: () => {
      const row = newEnvRow(rows);
      setAddedKey(row.key);
      setRows([...rows, row]);
    },
    change: (key: string, patch: Partial<EnvRow>) => setRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row))),
    remove: (key: string) => setRows(rows.filter((row) => row.key !== key)),
    revert: () => {
      setChecked(false);
      editor.revert("env");
    },
    save: () => {
      if (!dirty || editor.saving) return;
      if (Object.keys(errors).length > 0) {
        setChecked(true);
        return;
      }
      setChecked(false);
      void editor.save({ env: envInput(provider, rows) }, "env");
    },
  };
}
