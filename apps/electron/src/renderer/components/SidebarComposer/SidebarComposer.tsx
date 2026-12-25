import type { ReactNode, Ref } from "react";
import type { ComposerVoice } from "../../features/voice";
import { cx } from "../../lib/cx";
import { type AttachKind, Composer, type FileMentions, type SlashCommand } from "../Composer";
import type { NeedsMeToggle } from "../NeedsMe";
import { SIDEBAR_COMPOSER_LABELS } from "./labels";
import { type PickerProject } from "./model";
import { ProjectPicker } from "./ProjectPicker";
import styles from "./SidebarComposer.module.css";

export interface SidebarComposerSend {
  prompt: string;
  projectId: string | null;
}

export interface SidebarComposerProps {
  value: string;
  onChange(value: string): void;
  onSend(request: SidebarComposerSend): void;
  onSendToWindow?: (request: SidebarComposerSend) => void;
  online: boolean;
  projects: readonly PickerProject[];
  projectId: string | null;
  onProjectChange(projectId: string | null): void;
  placeholder?: string;
  busy?: boolean;
  locked?: string | null;
  hasAttachments?: boolean;
  attachmentsBlocked?: boolean;
  tray?: ReactNode;
  /** Extra picker pills beside the project picker. */
  properties?: ReactNode;
  /** Buttons on the left of the action bar. */
  accessories?: ReactNode;
  onAttach?: (kind: AttachKind) => void;
  onDropFiles?: (files: File[]) => void;
  slashCommands?: readonly SlashCommand[];
  fileMentions?: FileMentions;
  inputRef?: Ref<HTMLTextAreaElement>;
  voice?: ComposerVoice;
  needsMe?: NeedsMeToggle | null;
  className?: string;
}

export function SidebarComposer({
  value,
  onChange,
  onSend,
  onSendToWindow,
  online,
  projects,
  projectId,
  onProjectChange,
  placeholder = SIDEBAR_COMPOSER_LABELS.placeholder,
  busy = false,
  locked = null,
  hasAttachments = false,
  attachmentsBlocked = false,
  tray,
  properties,
  accessories,
  onAttach,
  onDropFiles,
  slashCommands,
  fileMentions,
  inputRef,
  voice,
  needsMe,
  className,
}: SidebarComposerProps) {
  const sendTooltip = online ? SIDEBAR_COMPOSER_LABELS.send : SIDEBAR_COMPOSER_LABELS.offline;

  return (
    <Composer
      compact
      propertiesLayout="stacked"
      slashPlacement="above"
      value={value}
      onChange={onChange}
      onSubmit={(prompt) => onSend({ prompt, projectId })}
      sendTo={onSendToWindow ? { label: SIDEBAR_COMPOSER_LABELS.sendToWindow, onSend: (prompt) => onSendToWindow({ prompt, projectId }) } : undefined}
      placeholder={placeholder}
      sendLabel={SIDEBAR_COMPOSER_LABELS.send}
      sendTooltip={sendTooltip}
      sendDisabled={!online}
      busy={busy}
      locked={locked}
      hasAttachments={hasAttachments}
      attachmentsBlocked={attachmentsBlocked}
      tray={tray}
      properties={
        <>
          <ProjectPicker variant="pill" projects={projects} value={projectId} onChange={onProjectChange} className={styles.projectPill} />
          {properties}
        </>
      }
      accessories={accessories}
      onAttach={onAttach}
      onDropFiles={onDropFiles}
      slashCommands={slashCommands}
      fileMentions={fileMentions}
      inputRef={inputRef}
      voice={voice}
      needsMe={needsMe}
      className={cx(styles.composer, className)}
    />
  );
}
