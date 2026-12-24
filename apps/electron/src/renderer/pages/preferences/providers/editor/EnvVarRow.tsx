import { useId } from "react";
import { Checkbox } from "../../../../components/Checkbox";
import { IconButton } from "../../../../components/IconButton";
import { TextField } from "../../../../components/TextField";
import { keepsSecret, type EnvRow } from "../env-model";
import { ENV_LABELS as L } from "../labels";
import styles from "./Editor.module.css";

export interface EnvVarRowProps {
  row: EnvRow;
  error: string | null;
  autoFocus: boolean;
  onChange(patch: Partial<EnvRow>): void;
  onRemove(): void;
  onSubmit(): void;
}

export function EnvVarRow({ row, error, autoFocus, onChange, onRemove, onSubmit }: EnvVarRowProps) {
  const errorId = useId();
  const name = row.name.trim();
  const describedBy = error ? errorId : undefined;
  return (
    <div role="group" aria-label={name || L.name} className={styles.block}>
      <div className={styles.envFields}>
        <TextField
          autoFocus={autoFocus}
          mono
          aria-label={L.name}
          aria-describedby={describedBy}
          placeholder={L.namePlaceholder}
          error={error !== null}
          value={row.name}
          onChange={(value) => onChange({ name: value })}
          onSubmit={onSubmit}
        />
        <TextField
          mono
          password={row.secret}
          autoComplete="off"
          aria-label={L.value(name)}
          aria-describedby={describedBy}
          placeholder={keepsSecret(row) ? L.savedPlaceholder : L.valuePlaceholder}
          value={row.value}
          onChange={(value) => onChange({ value })}
          onSubmit={onSubmit}
        />
      </div>
      <div className={styles.envOptions}>
        <Checkbox checked={row.secret} label={L.secret} onChange={(secret) => onChange({ secret })} />
        <IconButton icon="delete" label={L.remove(name)} size={24} onClick={onRemove} />
      </div>
      {error ? (
        <span id={errorId} role="alert" className={styles.error}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
