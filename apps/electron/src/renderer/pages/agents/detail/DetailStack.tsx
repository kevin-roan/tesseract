import type { ClaudeSession } from "@tesseract/protocol";
import type { ReactNode } from "react";
import { Crossfade } from "../../../components/Presence";
import { DETAIL_LABELS } from "../../../features/agents/labels";
import type { DetailView } from "../../../features/agents/constants";
import { SessionPane } from "../session/SessionPane";
import { Placeholder } from "../shared/Placeholder";
import { ConversationSlot } from "./ConversationSlot";
import styles from "./DetailStack.module.css";

export interface DetailStackProps {
  view: DetailView;
  runId: string | null;
  session: ClaudeSession | null;
  compact: boolean;
  newView: ReactNode;
  onClose(): void;
}

export function DetailStack({ view, runId, session, compact, newView, onClose }: DetailStackProps) {
  const active = (view === "conversation" && !runId) || (view === "session" && !session) ? "empty" : view;
  return (
    <Crossfade id={active} className={styles.stack} layerClassName={styles.layer}>
      {active === "new" ? newView : null}
      {active === "conversation" && runId ? <ConversationSlot runId={runId} compact={compact} onClose={onClose} /> : null}
      {active === "session" && session ? <SessionPane key={session.sessionId} session={session} compact={compact} /> : null}
      {active === "empty" ? <Placeholder title={DETAIL_LABELS.empty} icon="inbox" className={styles.fill} /> : null}
    </Crossfade>
  );
}
