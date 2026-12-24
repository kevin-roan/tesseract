import type { AgentKind } from "@tesseract/protocol";
import { cx } from "../../lib/cx";
import { AGENT_MARKS } from "./marks";
import styles from "./AgentLogo.module.css";

export interface AgentLogoProps {
  agent: AgentKind;
  size?: number;
  className?: string;
}

/** The agent's mark, in its own color or the text color. */
export function AgentLogo({ agent, size = 16, className }: AgentLogoProps) {
  return (
    <svg
      className={cx(styles.logo, styles[agent], className)}
      data-agent={agent}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      focusable={false}
    >
      {AGENT_MARKS[agent]}
    </svg>
  );
}
