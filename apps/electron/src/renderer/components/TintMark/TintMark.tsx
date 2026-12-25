import type { CSSProperties } from "react";
import { rgbTriplet } from "../../../shared/themes";
import type { IconName } from "../../theme/icons";
import { Icon } from "../Icon";
import { ProjectLogo } from "../ProjectLogo";
import styles from "./TintMark.module.css";

export interface TintMarkProps {
  logo: string | null;
  icon: IconName;
  tint: number | null;
  color?: string | null;
}

export function TintMark({ logo, icon, tint, color }: TintMarkProps) {
  const value = color ? rgbTriplet(color) : tint === null ? null : `var(--to-tint-${tint})`;
  const style = value === null ? undefined : ({ "--mark-tint": value } as CSSProperties);
  return (
    <span className={styles.mark} style={style} data-tinted={value === null ? undefined : ""} data-logo={logo ?? undefined}>
      {logo ? <ProjectLogo slug={logo} /> : <Icon name={icon} />}
    </span>
  );
}
