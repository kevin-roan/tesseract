import { useIsPresent } from "motion/react";
import { useEffect, useRef } from "react";
import { useShortcutKeys } from "../../../app/shortcuts";
import { Composer, type FileMentions, type SlashCommand } from "../../../components/Composer";
import { Icon } from "../../../components/Icon";
import { IconButton } from "../../../components/IconButton";
import { Notice } from "../../../components/Notice";
import { Text } from "../../../components/Text";
import type { AgentChoiceState } from "../../../features/agents/hooks/use-agent-choice";
import type { AgentAttachments } from "../../../features/agents/hooks/use-attachments";
import { AGENTS_LABELS, CONVERSATION_LABELS, NEW_LABELS } from "../../../features/agents/labels";
import type { ProjectOption } from "../../../features/agents/model";
import type { NewDraft } from "../../../features/agents/store";
import { useProjectTerminalPanel } from "../../../features/terminals/hooks/use-project-terminal-panel";
import { PROJECT_TERMINALS } from "../../../features/terminals/project-scope";
import { TerminalsScopeContext } from "../../../features/terminals/scope";
import type { BrainDraft } from "../../../features/brain/hooks/use-brain-draft";
import { useComposerVoice } from "../../../features/voice";
import { TerminalDock } from "../../projects/detail/TerminalDock";
import { AccountPicker } from "../shared/AccountPicker";
import { ChoicePickers } from "../shared/ChoicePickers";
import { AttachmentDrafts } from "../shared/AttachmentDrafts";
import { BrainButton } from "../shared/BrainButton";
import { BrainDrafts } from "../shared/BrainChips";
import { GLYPH_SIZE } from "../shared/constants";
import { useNewChatCommands } from "../shared/use-new-chat-commands";
import { ProjectPicker } from "./ProjectPicker";
import { ProviderHero } from "./ProviderHero";
import { SuggestionChips } from "./SuggestionChips";
import styles from "./NewConversationView.module.css";

export interface NewConversationViewProps {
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
  onClose(): void;
}

export function NewConversationView(props: NewConversationViewProps) {
  return (
    <TerminalsScopeContext value={PROJECT_TERMINALS}>
      <NewConversationViewInner {...props} />
    </TerminalsScopeContext>
  );
}

function NewConversationViewInner({ draft, agentChoice, options, attachments, brain, busy, error, focusToken, slashCommands, fileMentions, onDraft, onSubmit, onClose }: NewConversationViewProps) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const voice = useComposerVoice(draft.prompt, (prompt) => onDraft({ prompt }));
  const shortcut = useShortcutKeys();
  const terminalPanel = useProjectTerminalPanel(draft.projectId, useIsPresent());
  useNewChatCommands(inputRef);
  useEffect(() => {
    inputRef.current?.focus();
  }, [focusToken]);
  const pick = (prompt: string) => {
    onDraft({ prompt });
    inputRef.current?.focus();
  };
  return (
    <TerminalDock panel={terminalPanel}>
      <div className={styles.scroller}>
        <div className={styles.column}>
          <ProviderHero provider={agentChoice.loading ? null : agentChoice.provider} />
          {error ? <Notice tone="danger" message={error} /> : null}
          <SuggestionChips onPick={pick} />
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div className={styles.breadcrumb}>
                <span className={styles.crumbChip}>
                  <Icon name="agents" size={GLYPH_SIZE} color="text-secondary" />
                  <Text variant="caption" color="text-secondary">
                    {AGENTS_LABELS.title}
                  </Text>
                </span>
                <Icon name="caret-right" size={GLYPH_SIZE} color="text-tertiary" />
                <Text variant="label">{NEW_LABELS.title}</Text>
              </div>
              <div className={styles.cardActions}>
                {draft.projectId ? (
                  <IconButton
                    icon="shell"
                    label={CONVERSATION_LABELS.openShellTooltip}
                    shortcut={shortcut("shellOpen")}
                    disabled={terminalPanel.creating}
                    onClick={() => terminalPanel.openKind("shell")}
                  />
                ) : null}
                <IconButton icon="close" label={NEW_LABELS.close} onClick={onClose} />
              </div>
            </div>
            <Composer
              large
              value={draft.prompt}
              onChange={(prompt) => onDraft({ prompt })}
              voice={voice}
              needsMe={{ active: draft.needsMe, onToggle: () => onDraft({ needsMe: !draft.needsMe }) }}
              onSubmit={onSubmit}
              placeholder={NEW_LABELS.placeholder}
              sendLabel={NEW_LABELS.send}
              busy={busy}
              locked={agentChoice.locked}
              hasAttachments={attachments.hasItems}
              attachmentsBlocked={attachments.blocked || brain.blocked}
              onAttach={attachments.attach}
              onDropFiles={attachments.dropFiles}
              inputRef={inputRef}
              slashCommands={slashCommands}
              fileMentions={fileMentions}
              properties={
                <>
                  <ProjectPicker options={options} value={draft.projectId} onChange={(projectId) => onDraft({ projectId })} />
                  <ChoicePickers state={agentChoice} />
                  {agentChoice.choice?.agent === "claude" ? <AccountPicker projectId={draft.projectId || null} /> : null}
                </>
              }
              tray={
                <>
                  <BrainDrafts draft={brain} />
                  <AttachmentDrafts attachments={attachments} />
                </>
              }
              accessories={<BrainButton draft={brain} projectId={draft.projectId || null} size={32} />}
            />
          </div>
        </div>
      </div>
    </TerminalDock>
  );
}
