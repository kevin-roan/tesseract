import type { CSSProperties } from "react";
import { cx } from "../../lib/cx";
import { ACCENT_COLORS, DEFAULT_CUSTOM_ACCENT } from "./constants";
import { ACCENT_PICKER_LABELS, type AccentPickerLabels } from "./labels";
import styles from "./AccentPicker.module.css";

export interface AccentPickerProps {
  value: string | null;
  onChange(color: string | null): void;
  swatches?: readonly string[];
  labels?: Partial<AccentPickerLabels>;
  disabled?: boolean;
  className?: string;
}

const swatchStyle = (color: string) => ({ "--accent-swatch": color }) as CSSProperties;

export function AccentPicker({ value, onChange, swatches = ACCENT_COLORS, labels, disabled = false, className }: AccentPickerProps) {
  const normalized = value?.toLowerCase() ?? null;
  const custom = normalized !== null && !swatches.some((color) => color.toLowerCase() === normalized);
  const text = { ...ACCENT_PICKER_LABELS, ...labels };
  return (
    <div role="group" aria-label={text.group} className={cx(styles.swatches, className)}>
      <button
        type="button"
        aria-label={text.none}
        title={text.none}
        aria-pressed={normalized === null}
        disabled={disabled}
        className={cx(styles.swatch, styles.none)}
        onClick={() => onChange(null)}
      />
      {swatches.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={color}
          aria-pressed={normalized === color.toLowerCase()}
          disabled={disabled}
          className={styles.swatch}
          style={swatchStyle(color)}
          onClick={() => onChange(color)}
        />
      ))}
      <input
        type="color"
        aria-label={text.custom}
        title={text.custom}
        data-active={custom || undefined}
        disabled={disabled}
        className={cx(styles.swatch, styles.custom)}
        value={normalized ?? DEFAULT_CUSTOM_ACCENT}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
