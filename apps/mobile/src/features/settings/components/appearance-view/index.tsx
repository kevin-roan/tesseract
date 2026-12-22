import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Screen from "@/components/ui/screen";
import SegmentedControl from "@/components/ui/segmented-control";
import ThemePicker from "@/components/ui/theme-picker";

import { useAppearanceScreen } from "../../hooks/use-appearance-screen";
import { SETTINGS_COPY } from "../../utils/constants";

const AppearanceView = () => {
  const screen = useAppearanceScreen();

  return (
    <Screen header={<Header title={SETTINGS_COPY.appearanceTitle} onBack={screen.back} />} testID="appearance-screen">
      <ListSection variant="plain" title={SETTINGS_COPY.appearanceModeTitle} footnote={SETTINGS_COPY.appearanceFootnote}>
        <SegmentedControl {...screen.mode} accessibilityLabel={SETTINGS_COPY.appearanceModeTitle} testID="appearance-mode" />
      </ListSection>
      {screen.groups.map(({ id, title, footnote, themes, value }) => (
        <ListSection key={id} variant="plain" title={title} footnote={footnote}>
          <ThemePicker themes={themes} value={value} onSelect={screen.selectTheme} label={title} testID="theme" />
        </ListSection>
      ))}
    </Screen>
  );
};

export default AppearanceView;
