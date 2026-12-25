import type { CSSProperties } from "react";
import type { IconName } from "../../theme/icons";
import { Icon } from "../Icon";
import { ProjectLogo } from "../ProjectLogo";
import styles from "./TintMark.module.css";

export interface TintMarkProps {
  logo: string | null;
  icon: IconName;
  tint: number | null;
}

/** A logo, or an icon when there is none, in one of the theme's `--to-tint-*` hues. */
export function TintMark({ logo, icon, tint }: TintMarkProps) {
  const style = tint === null ? undefined : ({ "--mark-tint": `var(--to-tint-${tint})` } as CSSProperties);
  return (
    <span className={styles.mark} style={style} data-tinted={tint === null ? undefined : ""} data-logo={logo ?? undefined}>
      {logo ? <ProjectLogo slug={logo} /> : <Icon name={icon} />}
    </span>
  );
}
