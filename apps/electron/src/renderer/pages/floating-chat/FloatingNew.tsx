import { useEffect, useRef } from "react";
import { Composer, type SlashCommand } from "../../components/Composer";
import { Notice } from "../../components/Notice";
import type { AgentAttachments } from "../../features/agents/hooks/use-attachments";
import { DEFAULT_MODEL_KEY } from "../../features/agents/constants";
import type { ProjectOption } from "../../features/agents/model";
import type { NewDraft } from "../../features/agents/store";
import { useComposerVoice } from "../../features/voice";
import { AgentPicker } from "../agents/shared/AgentPicker";
import { AttachmentDrafts } from "../agents/shared/AttachmentDrafts";
import { ModelPicker } from "../agents/shared/ModelPicker";
import { ProjectPicker } from "../agents/detail/ProjectPicker";
import { FLOATING_CHAT_LABELS } from "./labels";
import styles from "./FloatingChat.module.css";

export interface FloatingNewProps {
  draft: NewDraft;
  options: readonly ProjectOption[];
  attachments: AgentAttachments;
  busy: boolean;
  error: string | null;
  focusToken: number;
  slashCommands?: readonly SlashCommand[];
  onDraft(patch: Partial<NewDraft>): void;
  onSubmit(prompt: string): void;
}

/** The quick chat's new conversation: one composer and nothing else (no header card, suggestions or account picker). */
export function FloatingNew({ draft, options, attachments, busy, error, focusToken, slashCommands, onDraft, onSubmit }: FloatingNewProps) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const voice = useComposerVoice(draft.prompt, (prompt) => onDraft({ prompt }));
  useEffect(() => {
    inputRef.current?.focus();
  }, [focusToken]);
  return (
    <div className={styles.newView}>
      {error ? <Notice tone="danger" message={error} /> : null}
      <Composer
        value={draft.prompt}
        onChange={(prompt) => onDraft({ prompt })}
        voice={voice}
        onSubmit={onSubmit}
        placeholder={FLOATING_CHAT_LABELS.placeholder}
        sendLabel={FLOATING_CHAT_LABELS.send}
        busy={busy}
        hasAttachments={attachments.hasItems}
        attachmentsBlocked={attachments.blocked}
        onAttach={attachments.attach}
        onDropFiles={attachments.dropFiles}
        inputRef={inputRef}
        slashCommands={slashCommands}
        slashPlacement="above"
        properties={
          <>
            <ProjectPicker options={options} value={draft.projectId} onChange={(projectId) => onDraft({ projectId })} />
            <AgentPicker value={draft.agent} onChange={(agent) => agent !== draft.agent && onDraft({ agent, model: DEFAULT_MODEL_KEY })} />
            <ModelPicker agent={draft.agent} value={draft.model} onChange={(model) => onDraft({ model })} />
          </>
        }
        tray={<AttachmentDrafts attachments={attachments} />}
      />
    </div>
  );
}
