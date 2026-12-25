import { PROVIDER_DRIVERS } from "@tesseract/protocol";
import { ChoiceDropdown } from "../../../../components/ChoiceDropdown";
import { FieldGroup, FormDialog, FormEntry, FormField } from "../../../../components/FormDialog";
import { EntryRow, SettingsGroup } from "../../../../components/PreferenceRows";
import { AccentPicker } from "../../../../components/AccentPicker";
import styles from "../editor/Editor.module.css";
import { ADD_LABELS as L, API_KEY_LABELS, IDENTITY_LABELS } from "../labels";
import { RuntimeFields } from "../RuntimeFields";
import { ADDABLE_AGENTS } from "./model";
import { useAddProvider, type AddProviderOptions } from "./use-add-provider";

export function AddProviderDialog(props: AddProviderOptions) {
  const { form, id, errors, edit, submit, busy, error } = useAddProvider(props);
  const driver = PROVIDER_DRIVERS[form.agent];
  return (
    <FormDialog
      open={props.open}
      title={L.title}
      subtitle={L.subtitle}
      submitLabel={L.submit}
      cancelLabel={L.cancel}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={props.onClose}
    >
      <FieldGroup title={L.agent}>
        <ChoiceDropdown ariaLabel={L.agent} options={ADDABLE_AGENTS} value={form.agent} onChange={(agent) => edit({ agent })} />
      </FieldGroup>
      <FieldGroup errors={[errors.name]}>
        <FormField label={L.name}>
          <FormEntry value={form.name} placeholder={L.namePlaceholder(driver.label)} error={Boolean(errors.name)} onChange={(event) => edit({ name: event.target.value })} />
        </FormField>
      </FieldGroup>
      <FieldGroup description={L.idHint} errors={[errors.id]}>
        <FormField label={L.id}>
          <FormEntry monospace value={form.id ?? id} error={Boolean(errors.id)} onChange={(event) => edit({ id: event.target.value || null })} />
        </FormField>
      </FieldGroup>
      <FieldGroup title={IDENTITY_LABELS.accent}>
        <AccentPicker value={form.accentColor} onChange={(accentColor) => edit({ accentColor })} />
      </FieldGroup>
      <SettingsGroup className={styles.compact}>
        {driver.apiKeyEnv ? (
          <EntryRow
            title={API_KEY_LABELS.title}
            subtitle={API_KEY_LABELS.description(driver.apiKeyEnv)}
            password
            mono
            autoComplete="off"
            placeholder={API_KEY_LABELS.placeholder}
            value={form.apiKey}
            onChange={(apiKey) => edit({ apiKey })}
          />
        ) : null}
        <RuntimeFields agent={form.agent} values={form} onChange={edit} />
      </SettingsGroup>
    </FormDialog>
  );
}
