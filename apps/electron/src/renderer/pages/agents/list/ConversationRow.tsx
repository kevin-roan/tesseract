import type { AgentRun } from "@tesseract/protocol";
import { motion } from "motion/react";
import type { KeyboardEvent } from "react";
import { Text } from "../../../components/Text";
import { Tooltip } from "../../../components/Tooltip";
import { formatRelativeTime } from "../../../features/agents/format";
import { projectName, rowDetail, runTitle, type ProjectNames } from "../../../features/agents/model";
import type { ProjectBadge } from "../../../features/agents/tints";
import { cx } from "../../../lib/cx";
import { rise } from "../../../theme/motion";
import { RunTile } from "./RunTile";
import { useRowMenu } from "./use-row-menu";
import styles from "./ConversationList.module.css";

export interface ConversationRowProps {
  run: AgentRun;
  names: ProjectNames;
  badge: ProjectBadge;
  followUp: boolean;
  unread: boolean;
  selected: boolean;
  archivedView: boolean;
  now: number;
  onSelect(runId: string): void;
}

export function ConversationRow({ run, names, badge, followUp, unread, selected, archivedView, now, onSelect }: ConversationRowProps) {
  const title = runTitle(run.prompt);
  const menu = useRowMenu(run, archivedView);
  const detail = rowDetail(run, followUp);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    menu.handlers.onKeyDown(event);
    if (event.defaultPrevented) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(run.id);
    }
  };
  return (
    <>
      <Tooltip label={title} placement="bottom">
        <motion.div
          layout="position"
          variants={rise}
          initial="initial"
          animate="animate"
          role="option"
          aria-selected={selected}
          tabIndex={0}
          data-run-id={run.id}
          className={cx(styles.row, selected && styles.selected)}
          onClick={() => onSelect(run.id)}
          onKeyDown={onKeyDown}
          onContextMenu={menu.handlers.onContextMenu}
          onPointerDown={menu.handlers.onPointerDown}
          onPointerMove={menu.handlers.onPointerMove}
          onPointerUp={menu.handlers.onPointerUp}
          onPointerCancel={menu.handlers.onPointerCancel}
        >
          <RunTile state={run.state} logo={badge.logo} />
          <div className={styles.rowText}>
            <div className={styles.rowTop}>
              <Text variant="h4" className={styles.grow}>
                {title}
              </Text>
              <Text variant="caption" color="text-tertiary" tabular className={styles.time}>
                {formatRelativeTime(run.endedAt ?? run.startedAt, now)}
              </Text>
            </div>
            <div className={styles.rowBottom}>
              <Text variant="bodySmall" color="text-secondary" className={styles.projectName} redact>
                {projectName(run.projectId, names)}
              </Text>
              {detail ? (
                <Text variant="bodySmall" color="text-tertiary" className={styles.rowDetail}>
                  {detail}
                </Text>
              ) : null}
            </div>
          </div>
        </motion.div>
      </Tooltip>
      {menu.element}
    </>
  );
}
