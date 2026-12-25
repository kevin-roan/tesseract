import type { InboxItem } from "@tesseract/protocol";
import { ForkedFrom, forkText } from "../../components/ForkedFrom";
import { Icon } from "../../components/Icon";
import { IconButton } from "../../components/IconButton";
import { ProjectLogo } from "../../components/ProjectLogo";
import { Row } from "../../components/Row";
import { Text } from "../../components/Text";
import { ToneDot } from "../../components/ToneDot";
import { joinMeta } from "../../features/agents/format";
import { INBOX_LABELS as L } from "../../features/inbox/labels";
import type { InboxRowModel } from "../../features/inbox/types";
import { TONE_COLORS } from "../../theme/colors";
import styles from "./InboxPage.module.css";

export interface InboxRowProps {
  row: InboxRowModel;
  onOpen(item: InboxItem): void;
  onMarkRead(item: InboxItem): void;
}

export function InboxRow({ row, onOpen, onMarkRead }: InboxRowProps) {
  const { item, meta, unread } = row;
  const tone = TONE_COLORS[meta.tone].fg;
  return (
    <Row
      className={styles.row}
      label={joinMeta(unread && L.unread, row.project, row.kindLabel, row.title, row.fork && forkText(row.fork), row.time)}
      onActivate={() => onOpen(item)}
      hoverActions={unread ? <IconButton icon="check" label={L.markRead} size={24} onClick={() => onMarkRead(item)} /> : undefined}
    >
      <span className={styles.tile} data-attention={row.attention || undefined}>
        <ProjectLogo slug={row.logo} />
        {meta.icon ? (
          <span className={styles.mark}>
            <Icon name={meta.icon} size={12} color={unread ? tone : "text-tertiary"} />
          </span>
        ) : null}
      </span>
      <span className={styles.text}>
        <span className={styles.line}>
          <Text variant="bodyStrong" color={unread ? "text" : "text-secondary"} className={styles.title} title={row.title} redact>
            {row.title}
          </Text>
          <Text variant="caption" color="text-tertiary" tabular className={styles.time}>
            {row.time}
          </Text>
          {unread ? <ToneDot tone={row.attention ? meta.tone : "info"} /> : null}
        </span>
        <ForkedFrom fork={row.fork} />
        <span className={styles.line}>
          {row.project ? (
            <Text variant="caption" color="text-tertiary" className={styles.project} redact>
              {row.project}
            </Text>
          ) : null}
          <Text variant="caption" color={unread && meta.icon ? tone : "text-tertiary"}>
            {row.kindLabel}
          </Text>
        </span>
        <Text variant="bodySmall" color="text-secondary" wrap lines={2} redact>
          {row.preview}
        </Text>
      </span>
    </Row>
  );
}
