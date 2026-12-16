import {
  ArrowsOutCardinalIcon,
  BellRingingIcon,
  CursorClickIcon,
  GlobeHemisphereWestIcon,
  HardDrivesIcon,
  InfoIcon,
  PaletteIcon,
  SparkleIcon,
  MicrophoneIcon,
} from "phosphor-react-native";

import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Menu from "@/components/ui/menu";
import Row, { SwitchRow } from "@/components/ui/row";
import Screen from "@/components/ui/screen";

import { useSettingsScreen } from "../../hooks/use-settings-screen";
import { SETTINGS_COPY } from "../../utils/constants";

const SettingsView = () => {
  const settings = useSettingsScreen();
  const { account, claude, host, voice, about } = settings;
  return (
    <Screen header={<Header title={SETTINGS_COPY.screenTitle} onBack={settings.back} />} testID="settings-screen">
      <ListSection title={SETTINGS_COPY.accountsTitle}>
        <Row icon={GlobeHemisphereWestIcon} title={account.title} subtitle={account.subtitle} chevron onPress={account.open} testID="profile-tesseract-account" />
        <Row icon={SparkleIcon} title={claude.title} subtitle={claude.subtitle} chevron onPress={claude.open} testID="profile-claude" />
        <Row icon={HardDrivesIcon} title={host.title} subtitle={host.subtitle} chevron onPress={host.open} testID="profile-host" />
      </ListSection>
      <ListSection title={SETTINGS_COPY.preferencesTitle} footnote={SETTINGS_COPY.liveActivityFootnote}>
        <Row icon={PaletteIcon} {...settings.appearance} chevron testID="profile-appearance" />
        <Row icon={MicrophoneIcon} title={voice.title} value={voice.value} chevron onPress={voice.open} testID="profile-voice" />
        <Row icon={CursorClickIcon} {...settings.inputMode} chevron testID="profile-input-mode" />
        <Row icon={ArrowsOutCardinalIcon} {...settings.islandPlacement} chevron testID="profile-island" />
        <SwitchRow
          icon={BellRingingIcon}
          title={SETTINGS_COPY.liveActivityLabel}
          value={settings.liveActivity.value}
          onValueChange={settings.liveActivity.set}
          testID="profile-live-activity"
        />
      </ListSection>
      <ListSection>
        <Row icon={InfoIcon} title={about.title} subtitle={about.subtitle} chevron onPress={about.open} testID="profile-about" />
      </ListSection>
      <Menu {...settings.picker} testID="settings-picker" />
    </Screen>
  );
};

export default SettingsView;
