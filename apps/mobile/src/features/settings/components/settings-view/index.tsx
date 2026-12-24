import {
  ArrowsOutCardinalIcon,
  BellRingingIcon,
  CursorClickIcon,
  GlobeHemisphereWestIcon,
  HardDrivesIcon,
  InfoIcon,
  PaletteIcon,
  PictureInPictureIcon,
  RobotIcon,
  SparkleIcon,
  SpeakerHighIcon,
  MicrophoneIcon,
  VibrateIcon,
} from "phosphor-react-native";

import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Menu from "@/components/ui/menu";
import Row, { SwitchRow } from "@/components/ui/row";
import Screen from "@/components/ui/screen";
import SpeechSheet from "@/features/speech/components/speech-sheet";

import { useSettingsScreen } from "../../hooks/use-settings-screen";
import { SETTINGS_COPY } from "../../utils/constants";

const SettingsView = () => {
  const settings = useSettingsScreen();
  const { account, claude, providers, host, appearance, voice, readAloud, about } = settings;
  return (
    <Screen header={<Header title={SETTINGS_COPY.screenTitle} onBack={settings.back} />} testID="settings-screen">
      <ListSection title={SETTINGS_COPY.accountsTitle}>
        <Row icon={GlobeHemisphereWestIcon} title={account.title} subtitle={account.subtitle} chevron onPress={account.open} testID="profile-tesseract-account" />
        <Row icon={SparkleIcon} title={claude.title} subtitle={claude.subtitle} chevron onPress={claude.open} testID="profile-claude" />
        <Row icon={RobotIcon} title={providers.title} subtitle={providers.subtitle} chevron onPress={providers.open} testID="profile-providers" />
        <Row icon={HardDrivesIcon} title={host.title} subtitle={host.subtitle} chevron onPress={host.open} testID="profile-host" />
      </ListSection>
      <ListSection title={SETTINGS_COPY.preferencesTitle} footnote={SETTINGS_COPY.liveActivityFootnote}>
        <Row icon={PaletteIcon} title={appearance.title} value={appearance.value} chevron onPress={appearance.open} testID="profile-appearance" />
        <Row icon={MicrophoneIcon} title={voice.title} value={voice.value} chevron onPress={voice.open} testID="profile-voice" />
        {readAloud ? (
          <Row icon={SpeakerHighIcon} title={readAloud.title} value={readAloud.value} chevron onPress={readAloud.open} testID="profile-read-aloud" />
        ) : null}
        <Row icon={CursorClickIcon} {...settings.inputMode} chevron testID="profile-input-mode" />
        <SwitchRow
          icon={BellRingingIcon}
          title={SETTINGS_COPY.liveActivityLabel}
          value={settings.liveActivity.value}
          onValueChange={settings.liveActivity.set}
          testID="profile-live-activity"
        />
      </ListSection>
      <ListSection title={SETTINGS_COPY.floatingChatTitle} footnote={SETTINGS_COPY.floatingChatFootnote}>
        <Row icon={ArrowsOutCardinalIcon} {...settings.islandPlacement} chevron testID="profile-island" />
        <SwitchRow
          icon={VibrateIcon}
          title={SETTINGS_COPY.shakeToChatLabel}
          value={settings.shakeToChat.value}
          onValueChange={settings.shakeToChat.set}
          testID="profile-shake"
        />
        {settings.floatOverApps ? (
          <SwitchRow
            icon={PictureInPictureIcon}
            title={SETTINGS_COPY.floatOverAppsLabel}
            value={settings.floatOverApps.value}
            onValueChange={(on) => void settings.floatOverApps?.set(on)}
            disabled={settings.floatOverApps.disabled}
            testID="profile-float-over-apps"
          />
        ) : null}
      </ListSection>
      <ListSection>
        <Row icon={InfoIcon} title={about.title} subtitle={about.subtitle} chevron onPress={about.open} testID="profile-about" />
      </ListSection>
      <Menu {...settings.picker} testID="settings-picker" />
      {readAloud ? <SpeechSheet {...readAloud.sheet} /> : null}
    </Screen>
  );
};

export default SettingsView;
