import type { AppSettings } from "../../../../shared/contracts/app";
import { DEFAULT_KEY_LEADER, VIM_ESCAPE_MAX } from "../../../../shared/keybindings";
import { PreferenceRow, SettingsGroup, SwitchRow } from "../../../components/PreferenceRows";
import { TextField } from "../../../components/TextField";
import { useEscapeEntry } from "./hooks/use-escape-entry";
import { KeySettingRow } from "./KeySettingRow";
import { KEYBINDINGS_LABELS as L } from "./labels";
import { leaderError } from "./model/keys";
import styles from "./Keybindings.module.css";

export interface VimGroupProps {
  settings: Pick<AppSettings, "vimMode" | "vimEscape" | "keyLeader">;
  onChange(patch: Partial<AppSettings>): void;
}

export function VimGroup({ settings, onChange }: VimGroupProps) {
  const escape = useEscapeEntry(settings.vimEscape, (vimEscape) => onChange({ vimEscape }));
  return (
    <SettingsGroup title={L.vimGroup}>
      <SwitchRow title={L.vimSwitch} subtitle={L.vimSwitchDetail} checked={settings.vimMode} onChange={(vimMode) => onChange({ vimMode })} />
      <PreferenceRow
        title={L.vimEscape}
        subtitle={escape.valid ? L.vimEscapeDetail : <span className={styles.problem}>{L.vimEscapeError}</span>}
        suffix={
          <TextField
            mono
            size="sm"
            aria-label={L.vimEscape}
            className={styles.escape}
            value={escape.value}
            maxLength={VIM_ESCAPE_MAX}
            placeholder={L.off}
            error={!escape.valid}
            onChange={escape.change}
            onSubmit={escape.commit}
            onBlur={escape.leave}
          />
        }
      />
      <KeySettingRow title={L.leader} subtitle={L.leaderDetail} value={settings.keyLeader} defaultValue={DEFAULT_KEY_LEADER} validate={leaderError} onChange={(keyLeader) => onChange({ keyLeader })} />
    </SettingsGroup>
  );
}
