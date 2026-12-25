import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import { cssVar, TONE_COLORS, type SemanticColor, type Tone } from "../../theme/colors";
import type { IconName } from "../../theme/icons";
import { ForkedFrom, type ForkOrigin } from "../ForkedFrom";
import { Icon } from "../Icon";
import { NeedsMeBadge } from "../NeedsMe";
import { ProgressBar } from "../ProgressBar";
import { Row } from "../Row";
import { Spinner } from "../Spinner";
import { StatusBadge } from "../StatusBadge";
import { DEFAULT_ICON_COLOR, LIVE_SPINNER_SIZE, STATUS_GLYPHS } from "./constants";
import { Tooltip } from "../Tooltip";
import { OverflowText } from "./OverflowText";
import { RowActions } from "./RowActions";
import type { RecordStatus, RowAction } from "./types";
import styles from "./RecordRow.module.css";

export interface RecordRowProps {
  title: string;
  subtitle?: string | null;
  icon?: IconName | null;
  iconColor?: SemanticColor;
  /** Takes the place of the icon, e.g. a tinted logo. */
  leading?: ReactNode;
  /** Where a forked chat came from; shown after the title. */
  fork?: ForkOrigin | null;
  code?: string | null;
  codeTone?: Tone;
  monospaceTitle?: boolean;
  monospaceSubtitle?: boolean;
  progress?: number | null;
  progressTone?: Tone;
  progressLabel?: string;
  meta?: string | null;
  status?: RecordStatus | null;
  /** A chat marked by the user to check later. */
  needsMe?: boolean;
  actions?: readonly RowAction[];
  onActivate?: () => void;
  selected?: boolean;
  className?: string;
  /** Title and subtitle name something private (a domain, a project): blank in incognito. */
  redact?: boolean;
}

export function RecordRow({
  title,
  subtitle,
  icon = null,
  iconColor = DEFAULT_ICON_COLOR,
  leading,
  fork,
  code,
  codeTone = "neutral",
  monospaceTitle = false,
  monospaceSubtitle = false,
  progress,
  progressTone = "info",
  progressLabel,
  meta,
  status,
  needsMe = false,
  actions = [],
  onActivate,
  selected,
  className,
  redact = false,
}: RecordRowProps) {
  const glyph = status?.glyph ? STATUS_GLYPHS[status.tone ?? "neutral"] : null;
  const inline = actions.some((action) => action.labeled);
  const hoverActions = !inline && actions.length > 0 ? <RowActions actions={actions} /> : undefined;
  return (
    <Row onActivate={onActivate} hoverActions={hoverActions} selected={selected} className={cx(styles.row, needsMe && styles.needsMe, className)}>
      {glyph ? (
        <Tooltip label={status?.label}>
          <span className={styles.leading} style={status?.live ? { color: cssVar(glyph.color) } : undefined}>
            {status?.live ? (
              <Spinner size={LIVE_SPINNER_SIZE} label={status.label} />
            ) : (
              <Icon name={glyph.icon} color={glyph.color} label={status?.label} />
            )}
          </span>
        </Tooltip>
      ) : leading ? (
        <span className={styles.leading}>{leading}</span>
      ) : icon ? (
        <span className={styles.leading}>
          <Icon name={icon} color={iconColor} />
        </span>
      ) : null}
      {code ? (
        <span className={styles.code} style={{ color: cssVar(TONE_COLORS[codeTone].fg) }}>
          {code}
        </span>
      ) : null}
      <div className={cx(styles.body, subtitle ? styles.withSubtitle : undefined)} data-private={redact ? "" : undefined}>
        <OverflowText text={title} className={cx(styles.title, monospaceTitle && styles.mono)} />
        <ForkedFrom fork={fork} className={styles.fork} />
        {subtitle ? <OverflowText text={subtitle} className={cx(styles.subtitle, monospaceSubtitle && styles.mono)} /> : null}
      </div>
      {progress !== undefined ? (
        <div className={styles.progress}>
          <ProgressBar progress={progress} tone={progressTone} label={progressLabel} />
        </div>
      ) : null}
      {needsMe ? <NeedsMeBadge /> : null}
      {meta ? <OverflowText text={meta} className={styles.meta} /> : null}
      {status && !status.glyph ? <StatusBadge label={status.label} tone={status.tone} live={status.live} /> : null}
      <RowActions actions={inline ? actions : []} />
    </Row>
  );
}
