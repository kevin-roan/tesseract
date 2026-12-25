import type { ReactNode } from "react";
import { View } from "react-native";
import { CaretDownIcon, FolderSimpleIcon, PlugsConnectedIcon } from "phosphor-react-native";
import { LIMITS } from "@tesseract/protocol";

import Chip from "@/components/ui/chip";
import Composer from "@/components/ui/composer";
import Notice from "@/components/ui/notice";
import Text from "@/components/ui/text";
import DropZone from "@/features/attachments/components/drop-zone";
import AttachmentTray from "@/features/attachments/components/attachment-tray";
import BrainButton from "@/features/brain/components/brain-button";
import BrainChips from "@/features/brain/components/brain-chips";
import BrainPicker from "@/features/brain/components/brain-picker";
import { BRAIN_PICKER_COPY } from "@/features/brain/utils/content";
import { useFloatingHost } from "@/features/floating-chat/hooks/use-floating-host";
import RecordingBar from "@/features/voice/components/recording-bar";
import { DICTATION_COPY } from "@/features/voice/utils/constants";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { ChatComposerState } from "../../hooks/use-chat-composer";
import type { QueuedMessage } from "../../store/queue-store";
import { COMPOSER_COPY, COMPOSER_PROVIDER_COPY } from "../../utils/content";
import ChoiceSheet from "../choice-sheet";
import NeedsMeChip from "../needs-me-chip";
import NewProjectSheet from "../new-project-sheet";
import QueuedMessages from "../queued-messages";
import SlashCommandHints from "../slash-command-hints";
import createStyles from "./styles";

export type ChatComposerProps = {
  composer: ChatComposerState;
  placeholder: string;
  /** Above the input, e.g. a status. */
  banner?: ReactNode;
  /** Messages waiting for the current run to end. */
  queued?: { messages: readonly QueuedMessage[]; onRemove: (id: string) => void };
  onStop?: () => void;
  autoFocus?: boolean;
  testID?: string;
};

const ChatComposer = ({ composer, placeholder, banner, queued, onStop, autoFocus, testID }: ChatComposerProps) => {
  const { styles } = useThemeStyles(createStyles);
  const droppable = useFloatingHost() === null;
  const { voice, attachments, agent, mode, model, effort, account, project, clipboard, brain, needsMe } = composer;
  const recording = voice.phase === "recording";
  const idle = voice.phase === "idle";

  return (
    <DropZone onDrop={composer.drop} enabled={droppable && attachments.canAttach && !composer.locked} style={styles.container}>
      {idle ? banner : null}
      {composer.error ? <Notice tone="danger" message={composer.error} dismissLabel={COMPOSER_COPY.dismiss} onDismiss={composer.dismissError} /> : null}
      {composer.notice && !composer.error ? (
        <Notice tone="info" message={composer.notice} dismissLabel={COMPOSER_COPY.dismiss} onDismiss={composer.dismissNotice} />
      ) : null}
      {idle && composer.problem ? (
        <Notice
          tone="warning"
          message={composer.problem.message}
          actionLabel={COMPOSER_PROVIDER_COPY.manage}
          onAction={composer.manageProviders ?? undefined}
          dismissLabel={COMPOSER_COPY.dismiss}
          onDismiss={composer.dismissProblem ?? undefined}
          testID="composer-provider-problem"
        />
      ) : null}
      {queued ? <QueuedMessages messages={queued.messages} onRemove={queued.onRemove} /> : null}
      {idle ? <SlashCommandHints items={composer.slash.items} onSelect={composer.slash.select} /> : null}
      <Composer
        value={composer.text}
        onChangeText={composer.setText}
        onFocus={clipboard.onFocus}
        onBlur={clipboard.onBlur}
        placeholder={placeholder}
        maxLength={LIMITS.maxPromptLength}
        autoFocus={autoFocus}
        onSend={composer.send}
        canSend={composer.canSend}
        sending={composer.sending}
        onStop={composer.primary === "send" ? undefined : onStop}
        onMic={composer.startVoice}
        micDisabled={composer.sending || composer.locked}
        onAttach={() => composer.openSheet("attach")}
        attachDisabled={!composer.attach.enabled || composer.sending}
        onPaste={clipboard.canPaste ? clipboard.paste : undefined}
        onPasteImages={attachments.canAttach && !composer.sending ? clipboard.pasteImages : undefined}
        actions={<BrainButton brain={brain} disabled={composer.sending} onPress={() => composer.openSheet("brain")} />}
        tools={
          idle ? (
            <>
              {project ? (
                <Chip
                  label={project.label ?? COMPOSER_COPY.noProject}
                  icon={FolderSimpleIcon}
                  selected={project.id !== null}
                  onPress={() => composer.openSheet("project")}
                />
              ) : null}
              <Chip
                label={agent.label}
                icon={agent.icon}
                accessibilityHint={agent.sheet.title}
                disabled={agent.fixed}
                onPress={() => composer.openSheet("agent")}
                testID="composer-agent-chip"
              />
              <Chip label={mode.label} icon={mode.icon} accessibilityHint={mode.sheet.title} onPress={() => composer.openSheet("mode")} />
              <Chip label={model.label} icon={CaretDownIcon} accessibilityHint={model.sheet.title} onPress={() => composer.openSheet("model")} />
              {effort ? (
                <Chip
                  label={effort.label ?? COMPOSER_COPY.effort}
                  icon={effort.icon}
                  iconColor={effort.iconColor}
                  accessibilityHint={effort.sheet.title}
                  onPress={() => composer.openSheet("effort")}
                  testID="composer-effort-chip"
                />
              ) : null}
              {account ? (
                <Chip
                  label={account.saving ? COMPOSER_COPY.switchingAccount : account.label}
                  accessibilityHint={account.sheet.title}
                  disabled={account.saving}
                  onPress={() => composer.openSheet("account")}
                  testID="composer-account-chip"
                />
              ) : null}
            </>
          ) : null
        }
        accessory={
          idle ? (
            <>
              <AttachmentTray
                items={attachments.items}
                onRemove={attachments.remove}
                onRetry={attachments.retry}
              />
              {brain.picked.length > 0 ? (
                <View style={styles.brain}>
                  <BrainChips contexts={brain.picked} onRemove={composer.sending ? undefined : brain.remove} testID="composer-brain-chips" />
                  {brain.tooMany ? (
                    <Text variant="caption" color="warning" accessibilityLiveRegion="polite">
                      {BRAIN_PICKER_COPY.tooMany}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              {needsMe ? <NeedsMeChip active={needsMe.active} disabled={needsMe.saving} onToggle={needsMe.toggle} /> : null}
            </>
          ) : null
        }
        replacement={
          voice.phase === "idle" ? undefined : (
            <RecordingBar
              phase={voice.phase}
              levels={voice.levels}
              elapsedLabel={voice.elapsedLabel}
              statusLabel={COMPOSER_COPY.transcribing}
              transcript={voice.transcript}
              transcriptPlaceholder={DICTATION_COPY.listening}
              error={voice.error}
              onCancel={recording ? voice.cancel : voice.discard}
              onFinish={voice.stop}
              onRetry={voice.retry}
            />
          )
        }
        testID={testID}
      />
      <ChoiceSheet
        visible={composer.sheet === "agent"}
        title={agent.sheet.title}
        footnote={agent.sheet.footnote}
        options={agent.options}
        selectedId={agent.id}
        onSelect={agent.select}
        onClose={composer.closeSheet}
        action={composer.manageProviders ? { label: COMPOSER_PROVIDER_COPY.manage, icon: PlugsConnectedIcon, onPress: composer.manageProviders } : null}
        testID="composer-agent-sheet"
      />
      <ChoiceSheet
        visible={composer.sheet === "mode"}
        title={mode.sheet.title}
        footnote={mode.sheet.footnote}
        options={mode.options}
        selectedId={mode.id}
        onSelect={mode.select}
        onClose={composer.closeSheet}
      />
      <ChoiceSheet
        visible={composer.sheet === "model"}
        title={model.sheet.title}
        footnote={model.sheet.footnote}
        options={model.options}
        selectedId={model.id}
        onSelect={model.select}
        onClose={composer.closeSheet}
        search={COMPOSER_PROVIDER_COPY.search}
        testID="composer-model-sheet"
      />
      {effort ? (
        <ChoiceSheet
          visible={composer.sheet === "effort"}
          title={effort.sheet.title}
          footnote={effort.sheet.footnote}
          options={effort.options}
          selectedId={effort.id}
          onSelect={effort.select}
          onClose={composer.closeSheet}
          testID="composer-effort-sheet"
        />
      ) : null}
      {account ? (
        <ChoiceSheet
          visible={composer.sheet === "account"}
          title={account.sheet.title}
          footnote={account.sheet.footnote}
          options={account.options}
          selectedId={account.id}
          onSelect={account.select}
          onClose={composer.closeSheet}
          testID="composer-account-sheet"
        />
      ) : null}
      <ChoiceSheet
        visible={composer.sheet === "attach"}
        title={COMPOSER_COPY.attach}
        options={composer.attach.options}
        onSelect={composer.attach.select}
        onClose={composer.closeSheet}
        onDismissed={composer.onSheetDismissed}
      />
      <BrainPicker brain={brain} projectId={composer.projectId} visible={composer.sheet === "brain"} onClose={composer.closeSheet} />
      {project ? (
        <ChoiceSheet
          visible={composer.sheet === "project"}
          title={COMPOSER_COPY.project}
          options={project.options}
          selectedId={project.id}
          onSelect={project.select}
          onClose={composer.closeSheet}
        />
      ) : null}
      <NewProjectSheet state={composer.newProject} />
    </DropZone>
  );
};

export default ChatComposer;
