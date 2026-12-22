import type { AgentKind } from "@tesseract/protocol";
import { cx } from "../../lib/cx";
import { CLAUDE_LOGO_PATH, OPENCODE_FRAME_PATH, OPENCODE_FILL } from "./constants";
import styles from "./AgentLogo.module.css";

export interface AgentLogoProps {
  agent: AgentKind;
  size?: number;
  className?: string;
}

/** The agent's brand mark: Claude's orange spark, opencode's block. */
export function AgentLogo({ agent, size = 16, className }: AgentLogoProps) {
  return (
    <svg
      className={cx(styles.logo, styles[agent], className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      focusable={false}
    >
      {agent === "claude" ? (
        <path d={CLAUDE_LOGO_PATH} fill="currentColor" />
      ) : (
        <>
          <rect {...OPENCODE_FILL} fill="currentColor" opacity={0.45} />
          <path d={OPENCODE_FRAME_PATH} fill="currentColor" fillRule="evenodd" />
        </>
      )}
    </svg>
  );
}
