import { ActionButton } from "../../../components/ActionButton";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { PreferenceRow, SettingsGroup } from "../../../components/PreferenceRows";
import { PreferencesPage } from "../shared/PreferencesPage";
import { READ_ALOUD_LABELS as L } from "./labels";
import { useReadAloud } from "./use-read-aloud";
import styles from "./ReadAloudPreferences.module.css";

export default function ReadAloudPreferences() {
  const speech = useReadAloud();
  return (
    <PreferencesPage>
      <SettingsGroup title={L.title} description={L.description}>
        <PreferenceRow title={L.speed} suffix={<ChoiceDropdown ariaLabel={L.speed} options={speech.rates} value={speech.rate} onChange={speech.setRate} />} />
        <PreferenceRow
          title={L.voice}
          subtitle={speech.problem}
          suffix={<ChoiceDropdown className={styles.choice} ariaLabel={L.voice} options={speech.voices} value={speech.voiceId} onChange={speech.setVoice} />}
        />
        <PreferenceRow title={L.preview} subtitle={L.sample} suffix={<ActionButton variant="secondary" label={speech.playing ? L.stop : L.play} onClick={speech.togglePreview} />} />
      </SettingsGroup>
    </PreferencesPage>
  );
}
