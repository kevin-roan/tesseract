import type { CSSProperties } from "react";
import { cx } from "../../lib/cx";
import { Icon } from "../Icon";
import { logoUrl } from "./logos";
import styles from "./ProjectLogo.module.css";

const LOGO_SIZE = 16;

export interface ProjectLogoProps {
  /** Logo slug from `theme/logos` (see `frameworkLogo`); null falls back to the generic project glyph. */
  slug: string | null;
  className?: string;
}

export function ProjectLogo({ slug, className }: ProjectLogoProps) {
  const url = logoUrl(slug);
  if (!url) return <Icon name="project" size={LOGO_SIZE} className={cx(styles.icon, className)} />;
  const style = { "--logo-url": `url("${url}")` } as CSSProperties;
  return <span className={cx(styles.logo, className)} style={style} aria-hidden />;
}
