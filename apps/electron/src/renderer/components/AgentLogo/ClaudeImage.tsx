import { cx } from "../../lib/cx";
import claude from "./claude.png";
import styles from "./AgentLogo.module.css";

export interface ClaudeImageProps {
  size?: number;
  className?: string;
}

/** The Claude PNG the mobile app uses, for solid buttons. */
export function ClaudeImage({ size = 16, className }: ClaudeImageProps) {
  return <img className={cx(styles.logo, className)} src={claude} width={size} height={size} alt="" aria-hidden draggable={false} />;
}
