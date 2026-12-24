import { CopyButton } from "../../../../components/CopyButton";
import { STATUS_LABELS } from "../labels";
import styles from "./Editor.module.css";

export interface CommandRowProps {
  title: string;
  hint: string;
  command: string;
}

export function CommandRow({ title, hint, command }: CommandRowProps) {
  return (
    <div className={styles.block} data-setting-row="">
      <span className={styles.blockTitle}>{title}</span>
      <div className={styles.command}>
        <code className={styles.code}>{command}</code>
        <CopyButton text={command} copyLabel={STATUS_LABELS.copyCommand} />
      </div>
      <span className={styles.hint}>{hint}</span>
    </div>
  );
}
