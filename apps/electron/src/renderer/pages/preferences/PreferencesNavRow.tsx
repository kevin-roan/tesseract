import { motion } from "motion/react";
import type { ButtonHTMLAttributes } from "react";
import type { PreferencesSectionDefinition } from "../../app/define";
import { Icon } from "../../components/Icon";
import { Text } from "../../components/Text";
import { cx } from "../../lib/cx";
import { NAV_SELECTION_LAYOUT_ID } from "./constants";
import { navHighlight } from "./motion";
import styles from "./PreferencesDialog.module.css";

export interface PreferencesNavRowProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  section: PreferencesSectionDefinition;
  active: boolean;
}

export function PreferencesNavRow({ section, active, ...rest }: PreferencesNavRowProps) {
  return (
    <button {...rest} type="button" className={cx(styles.navRow, active && styles.selected)}>
      {active ? <motion.span layoutId={NAV_SELECTION_LAYOUT_ID} className={styles.navHighlight} transition={navHighlight} /> : null}
      <Icon name={section.icon} className={styles.navIcon} />
      <Text variant="label" color={active ? "text" : "text-secondary"} className={styles.navLabel}>
        {section.title}
      </Text>
    </button>
  );
}
