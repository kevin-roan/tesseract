import { FontPicker } from "../../../components/FontPicker";
import { RadioRows } from "../../../components/RadioRows";
import { SettingsGroup } from "../../../components/PreferenceRows";
import { ThemePicker } from "../../../components/ThemePicker";
import { PreferencesPage } from "../shared/PreferencesPage";
import { APPEARANCE_CHOICES, SECTION_LABELS as L } from "./labels";
import { useAppearance } from "./use-appearance";

export default function AppearancePreferences() {
  const appearance = useAppearance();
  return (
    <PreferencesPage>
      <SettingsGroup title={L.modeGroup} description={L.modeDescription} listRole="radiogroup">
        <RadioRows choices={APPEARANCE_CHOICES} value={appearance.appearance} onSelect={appearance.selectAppearance} />
      </SettingsGroup>
      <SettingsGroup
        title={L.interfaceFontGroup}
        description={L.interfaceFontDescription}
        content={
          <FontPicker
            fonts={appearance.interfaceFonts}
            value={appearance.interfaceFont}
            onSelect={appearance.selectInterfaceFont}
            label={L.interfaceFontGroup}
            sample={L.interfaceFontSample}
          />
        }
      />
      <SettingsGroup
        title={L.codeFontGroup}
        description={L.codeFontDescription}
        content={
          <FontPicker
            fonts={appearance.codeFonts}
            value={appearance.codeFont}
            onSelect={appearance.selectCodeFont}
            label={L.codeFontGroup}
            sample={L.codeFontSample}
          />
        }
      />
      <SettingsGroup
        title={L.darkGroup}
        description={L.darkDescription}
        content={<ThemePicker themes={appearance.darkThemes} value={appearance.darkTheme} onSelect={appearance.selectTheme} label={L.darkGroup} />}
      />
      <SettingsGroup
        title={L.lightGroup}
        description={L.lightDescription}
        content={<ThemePicker themes={appearance.lightThemes} value={appearance.lightTheme} onSelect={appearance.selectTheme} label={L.lightGroup} />}
      />
    </PreferencesPage>
  );
}
