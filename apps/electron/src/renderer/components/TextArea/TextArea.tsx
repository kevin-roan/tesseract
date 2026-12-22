import type { Ref, TextareaHTMLAttributes } from "react";
import { cx } from "../../lib/cx";
import styles from "./TextArea.module.css";

export interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> {
  value: string;
  onChange?(value: string): void;
  error?: boolean;
  mono?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
}

export function TextArea({ value, onChange, error = false, mono = false, className, ...rest }: TextAreaProps) {
  return (
    <textarea
      {...rest}
      value={value}
      spellCheck={rest.spellCheck ?? !mono}
      aria-invalid={error || undefined}
      className={cx(styles.area, mono ? styles.mono : null, className)}
      onChange={(event) => onChange?.(event.target.value)}
    />
  );
}
