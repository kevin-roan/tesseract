import { MicrophoneIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";

import { useVoiceScreen } from "../../hooks/use-voice-screen";
import { SETTINGS_COPY } from "../../utils/constants";
import ChoiceSection from "../choice-section";
import SecretForm from "../secret-form";

const VoiceView = () => {
  const { stt, ...screen } = useVoiceScreen();

  return (
    <Screen
      avoidKeyboard
      refreshing={screen.refreshing}
      onRefresh={screen.refresh}
      header={<Header title={SETTINGS_COPY.sttTitle} subtitle={SETTINGS_COPY.sttSubtitle} onBack={screen.back} />}
      testID="voice-screen"
    >
      <ChoiceSection
        title={SETTINGS_COPY.sttEngineTitle}
        rows={stt.providerRows}
        onSelect={stt.selectProvider}
        loading={stt.loading}
        footnote={SETTINGS_COPY.providerFootnote}
        rowTestID="stt-provider"
        testID="voice-provider"
      />
      {stt.geminiMissing ? <Notice title={SETTINGS_COPY.geminiMissingTitle} message={SETTINGS_COPY.geminiMissing} /> : null}
      {stt.geminiKey ? (
        <SecretForm
          label={SETTINGS_COPY.geminiKeyLabel}
          placeholder={SETTINGS_COPY.geminiKeyPlaceholder}
          hint={stt.geminiKey.hint}
          value={stt.geminiKey.value}
          onChange={stt.geminiKey.onChange}
          saveLabel={SETTINGS_COPY.geminiKeySave}
          onSave={stt.geminiKey.save}
          saving={stt.geminiKey.saving}
          removeLabel={SETTINGS_COPY.geminiKeyRemove}
          onRemove={stt.geminiKey.remove}
          removing={stt.geminiKey.removing}
          testID="gemini-key"
        />
      ) : null}
      {stt.geminiModel ? (
        <SecretForm
          secret={false}
          label={SETTINGS_COPY.geminiModelLabel}
          placeholder={SETTINGS_COPY.geminiModelPlaceholder}
          hint={stt.geminiModel.hint}
          value={stt.geminiModel.value}
          onChange={stt.geminiModel.onChange}
          saveLabel={SETTINGS_COPY.geminiModelSave}
          onSave={stt.geminiModel.save}
          saving={stt.geminiModel.saving}
          removeLabel={SETTINGS_COPY.geminiModelReset}
          onRemove={stt.geminiModel.reset}
          removing={stt.geminiModel.resetting}
          testID="gemini-model"
        />
      ) : null}
      {stt.updateError ? <Notice tone="danger" message={stt.updateError} /> : null}
      {stt.engineIssue ? <Notice tone="warning" message={stt.engineIssue} /> : null}
      {stt.profileRows ? (
        <ChoiceSection
          title={SETTINGS_COPY.profileTitle}
          rows={stt.profileRows}
          onSelect={stt.selectProfile}
          footnote={SETTINGS_COPY.profileFootnote}
          rowTestID="stt-profile"
          testID="voice-native"
        />
      ) : stt.error ? (
        <EmptyState compact icon={MicrophoneIcon} title={SETTINGS_COPY.sttFailed} message={stt.error} actionLabel={SETTINGS_COPY.retry} onAction={stt.retry} />
      ) : null}
    </Screen>
  );
};

export default VoiceView;
