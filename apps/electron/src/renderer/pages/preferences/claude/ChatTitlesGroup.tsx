import { SettingsGroup, SwitchRow } from "../../../components/PreferenceRows";
import { CHAT_TITLE_LABELS as L } from "./labels";

export interface ChatTitlesGroupProps {
  enabled: boolean;
  onChange(enabled: boolean): void;
}

export function ChatTitlesGroup({ enabled, onChange }: ChatTitlesGroupProps) {
  return (
    <SettingsGroup title={L.title} description={L.description}>
      <SwitchRow title={L.claudeTitles} subtitle={L.claudeTitlesSubtitle} checked={enabled} onChange={onChange} />
    </SettingsGroup>
  );
}
