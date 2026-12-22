import type { AgentKind, AgentRunMode } from "@tesseract/protocol";
import { Composer, type FileMentions, type SlashCommand } from "../../../components/Composer";
import type { AgentAttachments } from "../../../features/agents/hooks/use-attachments";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { useComposerVoice } from "../../../features/voice";
import { AccountPicker } from "../shared/AccountPicker";
import { AttachmentDrafts } from "../shared/AttachmentDrafts";
import { AgentModelPicker } from "../shared/AgentModelPicker";
import { ModePicker } from "../shared/ModePicker";
import type { QueuedMessage } from "../../../features/agents/queue-store";
import { FOLLOW_UP_MAX_HEIGHT } from "./constants";
import { QueuedMessages } from "./QueuedMessages";
import { useClearChat } from "./use-clear-chat";
import styles from "./Conversation.module.css";

export interface FollowUpComposerProps {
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
  /** The agent the chat started with; follow-ups keep it. */
  agent: AgentKind;
  model: string;
  onModelChange(model: string): void;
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
}

export function FollowUpComposer({
  value,
  onChange,
  onSubmit,
  busy,
  locked,
  queueing = false,
  queued = [],
  onRemoveQueued,
  attachments,
  agent,
  model,
  onModelChange,
  mode,
  onModeChange,
  onStop,
  onClear,
  canClear,
  slashCommands,
  fileMentions,
  projectId = null,
  autoFocus,
}: FollowUpComposerProps) {
  const voice = useComposerVoice(value, onChange, { disabled: locked !== null });
  const { rootRef, clear } = useClearChat(onClear, canClear && voice.bar === null);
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
        attachmentsBlocked={attachments.blocked}
        tray={
          <>
            {onRemoveQueued ? <QueuedMessages messages={queued} onRemove={onRemoveQueued} /> : null}
            <AttachmentDrafts attachments={attachments} />
          </>
        }
        properties={
          <>
            <ModePicker value={mode} disabled={locked !== null} onChange={onModeChange} />
            <AgentModelPicker agent={agent} model={model} fixedAgent disabled={locked !== null} onChange={(_agent, next) => onModelChange(next)} />
            {agent === "claude" ? <AccountPicker projectId={projectId} disabled={locked !== null} /> : null}
          </>
        }
        onAttach={attachments.attach}
        onDropFiles={attachments.dropFiles}
        slashCommands={slashCommands}
        fileMentions={fileMentions}
        voice={voice}
        clear={clear}
      />
    </div>
  );
}
