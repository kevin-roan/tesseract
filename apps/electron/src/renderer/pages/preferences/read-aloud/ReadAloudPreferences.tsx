import { ActionButton } from "../../../components/ActionButton";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { IconButton } from "../../../components/IconButton";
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
          subtitle={speech.voiceNote}
          suffix={<ChoiceDropdown className={styles.choice} ariaLabel={L.voice} options={speech.voices} value={speech.voiceId} onChange={speech.setVoice} />}
        />
        <PreferenceRow title={L.preview} subtitle={L.sample} suffix={<ActionButton variant="secondary" label={speech.playing ? L.stop : L.play} onClick={speech.togglePreview} />} />
      </SettingsGroup>
      <SettingsGroup title={L.piperTitle} description={L.piperDescription}>
        {speech.piper.message ? <PreferenceRow title={speech.piper.message} /> : null}
        {speech.piper.voices.map((voice) => (
          <PreferenceRow
            key={voice.id}
            title={voice.name}
            subtitle={voice.detail}
            suffix={
              <>
                {voice.remove ? <IconButton icon="delete" label={voice.remove.label} destructive disabled={voice.remove.disabled} onClick={voice.remove.activate} /> : null}
                <ActionButton size="dialog" label={voice.label} disabled={voice.disabled} onClick={voice.activate} />
              </>
            }
          />
        ))}
      </SettingsGroup>
    </PreferencesPage>
  );
}
