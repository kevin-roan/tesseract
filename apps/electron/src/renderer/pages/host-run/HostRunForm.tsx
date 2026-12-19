import { ActionButton } from "../../components/ActionButton";
import { IconButton } from "../../components/IconButton";
import { Text } from "../../components/Text";
import { TextField } from "../../components/TextField";
import { HOST_RUN_PLACEHOLDER_DEFINE } from "../../features/host-run/constants";
import type { HostRunFormHandle } from "../../features/host-run/hooks/use-host-run-form";
import { HOST_RUN_LABELS } from "../../features/host-run/labels";
import styles from "./HostRunPage.module.css";

export interface HostRunFormProps {
  form: HostRunFormHandle;
  disabled: boolean;
}

export function HostRunForm({ form, disabled }: HostRunFormProps) {
  return (
    <div className={styles.form}>
      <label className={styles.field}>
        <Text variant="caption">{HOST_RUN_LABELS.folder}</Text>
        <TextField mono value={form.form.folder} onChange={form.setFolder} placeholder={HOST_RUN_LABELS.folderPlaceholder} disabled={disabled} />
      </label>
      <div className={styles.field}>
        <Text variant="caption">{HOST_RUN_LABELS.defines}</Text>
        {form.form.defines.map((row) => (
          <div key={row.id} className={styles.define}>
            <TextField
              mono
              size="sm"
              aria-label={HOST_RUN_LABELS.name}
              value={row.name}
              onChange={(name) => form.setDefine(row.id, { name })}
              placeholder={HOST_RUN_PLACEHOLDER_DEFINE.name}
              disabled={disabled}
            />
            <TextField
              mono
              size="sm"
              aria-label={HOST_RUN_LABELS.value}
              value={row.value}
              onChange={(value) => form.setDefine(row.id, { value })}
              placeholder={HOST_RUN_PLACEHOLDER_DEFINE.value}
              disabled={disabled}
            />
            <IconButton icon="close" label={HOST_RUN_LABELS.removeDefine} size={24} disabled={disabled} onClick={() => form.removeDefine(row.id)} />
          </div>
        ))}
        <ActionButton label={HOST_RUN_LABELS.addDefine} icon="add" variant="flat" size="sm" disabled={disabled} onClick={form.addDefine} />
        <Text variant="caption">{HOST_RUN_LABELS.definesHint}</Text>
      </div>
      <label className={styles.field}>
        <Text variant="caption">{HOST_RUN_LABELS.args}</Text>
        <TextField mono value={form.form.args} onChange={form.setArgs} placeholder={HOST_RUN_LABELS.argsPlaceholder} disabled={disabled} />
        <Text variant="caption">{HOST_RUN_LABELS.argsHint}</Text>
      </label>
    </div>
  );
}
