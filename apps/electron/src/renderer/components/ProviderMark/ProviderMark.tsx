import type { Provider } from "@tesseract/protocol";
import { cx } from "../../lib/cx";
import { AgentLogo } from "../AgentLogo";
import styles from "./ProviderMark.module.css";

export interface ProviderMarkProps {
  provider: Pick<Provider, "agent" | "accentColor">;
  size?: number;
  className?: string;
}

/** The provider's agent logo, with a dot in its accent color when it has one. */
export function ProviderMark({ provider, size = 16, className }: ProviderMarkProps) {
  return (
    <span className={cx(styles.mark, className)}>
      <AgentLogo agent={provider.agent} size={size} />
      {provider.accentColor ? <span className={styles.accent} style={{ background: provider.accentColor }} data-accent={provider.accentColor} /> : null}
    </span>
  );
}
