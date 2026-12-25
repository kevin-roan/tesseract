import type { AgentRunMode, Provider } from "@tesseract/protocol";
import { useEffect } from "react";
import { Composer, type FileMentions, type SlashCommand } from "../../../components/Composer";
import type { AgentAttachments } from "../../../features/agents/hooks/use-attachments";
import type { NeedsMeToggle } from "../../../components/NeedsMe";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import type { BrainDraft } from "../../../features/brain/hooks/use-brain-draft";
import type { BrainChat } from "../../../features/brain/types";
import { useComposerVoice } from "../../../features/voice";
import { AccountPicker } from "../shared/AccountPicker";
import { AttachmentDrafts } from "../shared/AttachmentDrafts";
import { BrainButton } from "../shared/BrainButton";
import { BrainDrafts } from "../shared/BrainChips";
import { AgentModelPicker } from "../shared/AgentModelPicker";
import { EffortPicker } from "../shared/EffortPicker";
import { ModePicker } from "../shared/ModePicker";
import type { QueuedMessage } from "../../../features/agents/queue-store";
import { FOLLOW_UP_MAX_HEIGHT } from "./constants";
import { ConversationNotices } from "./ConversationNotices";
import type { ConversationNotice } from "./model";
import { QueuedMessages } from "./QueuedMessages";
import { useClearChat } from "./use-clear-chat";
import styles from "./Conversation.module.css";

export interface FollowUpComposerProps {
  notices?: readonly ConversationNotice[];
  value: string;
  onChange(value: string): void;
  onSubmit(text: string): void;
  busy: boolean;
  locked: string | null;
  /** Set while the run works: replies are held and sent together once it ends. */
  queueing?: boolean;
  queued?: readonly QueuedMessage[];
  onRemoveQueued?: (id: string) => void;
  attachments: AgentAttachments;
  brain: BrainDraft;
  needsMe?: NeedsMeToggle | null;
  /** Null once the chat is cleared: the next message starts a new one. */
  brainChat: BrainChat | null;
  /** The provider the chat started with; follow-ups keep it. */
  provider: Provider;
  model: string;
  manageProviders: (() => void) | null;
  onModelChange(provider: Provider, model: string): void;
  effort: string;
  onEffortChange(effort: string): void;
  mode: AgentRunMode;
  onModeChange(mode: AgentRunMode): void;
  /** Set while the run works: an empty composer offers Stop instead of Send. */
  onStop?: () => void;
  /** Same as `/clear`: empties the screen, the next message starts a fresh session. */
  onClear(): void;
  canClear: boolean;
  slashCommands?: readonly SlashCommand[];
  fileMentions?: FileMentions;
  /** The conversation's project, whose Claude account the picker switches (the default without one). */
  projectId?: string | null;
  autoFocus?: boolean;
  /** Moves the caret into the reply box whenever it changes to another key. */
  focusKey?: string | null;
}

export function FollowUpComposer({
  notices = [],
  value,
  onChange,
  onSubmit,
  busy,
  locked,
  queueing = false,
  queued = [],
  onRemoveQueued,
  attachments,
  brain,
  needsMe,
  brainChat,
  provider,
  model,
  manageProviders,
  onModelChange,
  effort,
  onEffortChange,
  mode,
  onModeChange,
  onStop,
  onClear,
  canClear,
  slashCommands,
  fileMentions,
  projectId = null,
  autoFocus,
  focusKey = null,
}: FollowUpComposerProps) {
  const voice = useComposerVoice(value, onChange, { disabled: locked !== null });
  const { rootRef, clear } = useClearChat(onClear, canClear && voice.bar === null);
  useEffect(() => {
    if (focusKey) rootRef.current?.querySelector("textarea")?.focus();
  }, [focusKey, rootRef]);
  return (
    <div ref={rootRef} className={styles.footer}>
      <Composer
        className={styles.composer}
        value={value}
        autoFocus={autoFocus}
        onChange={onChange}
        onSubmit={onSubmit}
        placeholder={CONVERSATION_LABELS.followUpPlaceholder}
        sendLabel={queueing ? CONVERSATION_LABELS.followUpQueue : CONVERSATION_LABELS.followUpSend}
        maxHeight={FOLLOW_UP_MAX_HEIGHT}
        busy={busy}
        onStop={onStop}
        stopLabel={CONVERSATION_LABELS.cancelTooltip}
        locked={locked}
        hasAttachments={attachments.hasItems}
        attachmentsBlocked={attachments.blocked || brain.blocked}
        tray={
          <>
            <ConversationNotices notices={notices} />
            {onRemoveQueued ? <QueuedMessages messages={queued} onRemove={onRemoveQueued} /> : null}
            <BrainDrafts draft={brain} />
            <AttachmentDrafts attachments={attachments} />
          </>
        }
        accessories={<BrainButton draft={brain} projectId={projectId} chat={brainChat} disabled={locked !== null} />}
        properties={
          <>
            <ModePicker value={mode} disabled={locked !== null} onChange={onModeChange} />
            <AgentModelPicker providers={[provider]} provider={provider} model={model} fixed disabled={locked !== null} manage={manageProviders} onPick={onModelChange} />
            <EffortPicker provider={provider} model={model} value={effort} disabled={locked !== null} onChange={onEffortChange} />
            {provider.agent === "claude" ? <AccountPicker projectId={projectId} disabled={locked !== null} /> : null}
          </>
        }
        onAttach={attachments.attach}
        onDropFiles={attachments.dropFiles}
        slashCommands={slashCommands}
        fileMentions={fileMentions}
        voice={voice}
        needsMe={needsMe}
        clear={clear}
      />
    </div>
  );
}
