import type { ProviderSelection, ProviderSettings } from "@tesseract/protocol";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { PreferenceRow, SettingsGroup } from "../../../components/PreferenceRows";
import { CLI_DEFAULT } from "./constants";
import { DEFAULT_LABELS as L } from "./labels";
import { defaultChoices, withModel } from "./model";
import styles from "./ProvidersPreferences.module.css";

export interface DefaultGroupProps {
  settings: ProviderSettings;
  onChange(selection: ProviderSelection): void;
}

export function DefaultGroup({ settings, onChange }: DefaultGroupProps) {
  const choices = defaultChoices(settings);
  if (!choices) {
    return (
      <SettingsGroup title={L.title}>
        <PreferenceRow title={L.noProvider} />
      </SettingsGroup>
    );
  }
  const { selection } = choices;
  return (
    <SettingsGroup title={L.title} description={L.description}>
      <PreferenceRow
        title={L.provider}
        suffix={
          <ChoiceDropdown
            className={styles.choice}
            ariaLabel={L.provider}
            options={choices.providers}
            value={selection.providerId}
            onChange={(providerId) => onChange({ providerId, model: null, effort: null })}
          />
        }
      />
      <PreferenceRow
        title={L.model}
        suffix={
          <ChoiceDropdown
            className={styles.choice}
            ariaLabel={L.model}
            options={choices.models}
            value={selection.model ?? CLI_DEFAULT}
            onChange={(model) => onChange(withModel(settings, selection, model))}
          />
        }
      />
      {choices.efforts.length > 1 ? (
        <PreferenceRow
          title={L.effort}
          suffix={
            <ChoiceDropdown
              className={styles.choice}
              ariaLabel={L.effort}
              options={choices.efforts}
              value={selection.effort ?? CLI_DEFAULT}
              onChange={(effort) => onChange({ ...selection, effort: effort === CLI_DEFAULT ? null : effort })}
            />
          }
        />
      ) : null}
    </SettingsGroup>
  );
}
