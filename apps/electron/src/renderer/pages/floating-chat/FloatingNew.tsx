import { useEffect, useRef } from "react";
import { Composer, type FileMentions, type SlashCommand } from "../../components/Composer";
import { Notice } from "../../components/Notice";
import type { AgentChoiceState } from "../../features/agents/hooks/use-agent-choice";
import type { AgentAttachments } from "../../features/agents/hooks/use-attachments";
import type { ProjectOption } from "../../features/agents/model";
import type { NewDraft } from "../../features/agents/store";
import type { BrainDraft } from "../../features/brain/hooks/use-brain-draft";
import { useComposerVoice } from "../../features/voice";
import { ChoicePickers } from "../agents/shared/ChoicePickers";
import { AttachmentDrafts } from "../agents/shared/AttachmentDrafts";
import { BrainButton } from "../agents/shared/BrainButton";
import { BrainDrafts } from "../agents/shared/BrainChips";
import { useNewChatCommands } from "../agents/shared/use-new-chat-commands";
import { ProjectPicker } from "../agents/detail/ProjectPicker";
import { FLOATING_CHAT_LABELS } from "./labels";
import styles from "./FloatingChat.module.css";

export interface FloatingNewProps {
  draft: NewDraft;
  agentChoice: AgentChoiceState;
  options: readonly ProjectOption[];
  attachments: AgentAttachments;
  brain: BrainDraft;
  busy: boolean;
  error: string | null;
  focusToken: number;
  slashCommands?: readonly SlashCommand[];
  fileMentions?: FileMentions;
  onDraft(patch: Partial<NewDraft>): void;
  onSubmit(prompt: string): void;
  onSendToMain(prompt: string): void;
}

/** The quick chat's composer, without the header card, suggestions or account picker. */
export function FloatingNew({ draft, agentChoice, options, attachments, brain, busy, error, focusToken, slashCommands, fileMentions, onDraft, onSubmit, onSendToMain }: FloatingNewProps) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const voice = useComposerVoice(draft.prompt, (prompt) => onDraft({ prompt }));
  useNewChatCommands(inputRef);
  useEffect(() => {
    inputRef.current?.focus();
  }, [focusToken]);
  return (
    <div className={styles.composer}>
      {error ? <Notice tone="danger" message={error} /> : null}
      <Composer
        value={draft.prompt}
        onChange={(prompt) => onDraft({ prompt })}
        voice={voice}
        needsMe={{ active: draft.needsMe, onToggle: () => onDraft({ needsMe: !draft.needsMe }) }}
        onSubmit={onSubmit}
        placeholder={FLOATING_CHAT_LABELS.placeholder}
        sendLabel={FLOATING_CHAT_LABELS.send}
        sendTo={{ label: FLOATING_CHAT_LABELS.sendToMain, onSend: onSendToMain }}
        busy={busy}
        locked={agentChoice.locked}
        hasAttachments={attachments.hasItems}
        attachmentsBlocked={attachments.blocked || brain.blocked}
        onAttach={attachments.attach}
        onDropFiles={attachments.dropFiles}
        inputRef={inputRef}
        slashCommands={slashCommands}
        fileMentions={fileMentions}
        slashPlacement="above"
        properties={
          <>
            <ProjectPicker options={options} value={draft.projectId} onChange={(projectId) => onDraft({ projectId })} />
            <ChoicePickers state={agentChoice} />
          </>
        }
        tray={
          <>
            <BrainDrafts draft={brain} />
            <AttachmentDrafts attachments={attachments} />
          </>
        }
        accessories={<BrainButton draft={brain} projectId={draft.projectId || null} />}
      />
    </div>
  );
}
