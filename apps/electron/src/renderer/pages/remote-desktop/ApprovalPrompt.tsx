import type { RemoteDesktopAnswer, RemoteDesktopApproval } from "../../../shared/contracts/remoteDesktop";
import { ActionButton } from "../../components/ActionButton";
import { IconBadge } from "../../components/IconBadge";
import { useApprovalFit } from "../../features/remote-desktop/hooks/use-approval-fit";
import { useCountdown } from "../../features/remote-desktop/hooks/use-countdown";
import { APPROVAL_LABELS as L } from "../../features/remote-desktop/labels";
import { approvalHeading } from "../../features/remote-desktop/model";
import styles from "./ApprovalPrompt.module.css";

export interface ApprovalPromptProps {
  approval: RemoteDesktopApproval;
  /** Other requests behind this one. */
  waiting: number;
  onAnswer(answer: RemoteDesktopAnswer): void;
}

export function ApprovalPrompt({ approval, waiting, onAnswer }: ApprovalPromptProps) {
  const seconds = useCountdown(approval.expiresAt);
  const ref = useApprovalFit<HTMLElement>();
  return (
    <div className={`${styles.window} to-drag`}>
      <main ref={ref} className={styles.prompt} role="alertdialog" aria-label={L.title}>
        <div className={styles.request}>
          <IconBadge icon="smartphone" size="card" />
          <div className={styles.text}>
            <h1 className={styles.heading}>{approvalHeading(approval)}</h1>
            <p className={styles.origin}>
              <span className={styles.source} title={approval.sourceName}>
                {approval.sourceName}
              </span>
              {approval.address ? <span className={styles.address}>{approval.address}</span> : null}
            </p>
            {approval.control ? <p className={styles.detail}>{L.controlWarning}</p> : null}
          </div>
        </div>
        <footer className={styles.footer}>
          <div className={styles.status}>
            <span>{L.expires(seconds)}</span>
            {waiting > 0 ? <span>{L.more(waiting)}</span> : null}
          </div>
          <div className={`${styles.actions} to-no-drag`}>
            <ActionButton variant="flat" size="dialog" muted label={approval.kind === "control" ? L.keepViewing : L.deny} onClick={() => onAnswer("deny")} />
            {approval.kind === "view" ? <ActionButton size="dialog" label={L.allowView} onClick={() => onAnswer("view")} /> : null}
            {approval.control ? <ActionButton variant="primary" size="dialog" label={L.allowControl} onClick={() => onAnswer("control")} /> : null}
          </div>
        </footer>
      </main>
    </div>
  );
}
