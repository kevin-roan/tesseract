import type { AgentRun } from "@tesseract/protocol";
import type { ForkOrigin } from "../../../components/ForkedFrom";
import { IconButton } from "../../../components/IconButton";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { ConversationTitle } from "./ConversationTitle";
import { RunStateGlyph } from "./RunStateGlyph";
import styles from "./Conversation.module.css";

export interface PreviewHeaderProps {
  run: AgentRun | null;
  title: string;
  project: string;
  fork?: ForkOrigin | null;
  onExpand(): void;
  onClose(): void;
}

/** The preview window's header; the other chat actions are in the main window. */
export function PreviewHeader({ run, title, project, fork, onExpand, onClose }: PreviewHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.headerStart}>
        {run ? <RunStateGlyph state={run.state} /> : null}
        <ConversationTitle project={project} title={title} fork={fork} />
      </div>
      <IconButton icon="fullscreen" label={CONVERSATION_LABELS.openInMain} onClick={onExpand} />
      <IconButton icon="close" label={CONVERSATION_LABELS.closePreview} onClick={onClose} />
    </header>
  );
}
