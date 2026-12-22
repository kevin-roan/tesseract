import { useState } from "react";
import { IconButton } from "../../../components/IconButton";
import { KeyField, type KeyEditMode } from "../../../components/KeyRecorder";
import { PreferenceRow } from "../../../components/PreferenceRows";
import { KEYBINDINGS_LABELS as L } from "./labels";

export interface KeySettingRowProps {
  title: string;
  subtitle: string;
  value: string;
  defaultValue: string;
  clearable?: boolean;
  validate(keys: string): string | null;
  onChange(keys: string): void;
}

export function KeySettingRow({ title, subtitle, value, defaultValue, clearable = false, validate, onChange }: KeySettingRowProps) {
  const [editing, setEditing] = useState<KeyEditMode | null>(null);
  return (
    <PreferenceRow
      role="group"
      aria-label={title}
      title={title}
      subtitle={subtitle}
      suffix={
        <>
          {editing === null && value !== defaultValue ? <IconButton icon="revert" label={L.reset(title)} size={24} onClick={() => onChange(defaultValue)} /> : null}
          {editing === null && clearable && value ? <IconButton icon="close" label={L.turnOff(title)} size={24} onClick={() => onChange("")} /> : null}
          {editing === null ? <IconButton icon="rename" label={L.type(title)} size={24} onClick={() => setEditing("text")} /> : null}
          <KeyField
            label={title}
            value={value}
            emptyLabel={L.off}
            actionLabel={L.record(title, value || L.off)}
            maxStrokes={1}
            validate={validate}
            editing={editing}
            onEditingChange={setEditing}
            onChange={onChange}
          />
        </>
      }
    />
  );
}
