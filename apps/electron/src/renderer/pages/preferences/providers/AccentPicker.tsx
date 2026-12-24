import type { CSSProperties } from "react";
import { cx } from "../../../lib/cx";
import { ACCENT_COLORS, DEFAULT_CUSTOM_ACCENT } from "./constants";
import { IDENTITY_LABELS as L } from "./labels";
import styles from "./AccentPicker.module.css";

export interface AccentPickerProps {
  value: string | null;
  onChange(color: string | null): void;
}

const swatchStyle = (color: string) => ({ "--accent-swatch": color }) as CSSProperties;

export function AccentPicker({ value, onChange }: AccentPickerProps) {
  const custom = value !== null && !(ACCENT_COLORS as readonly string[]).includes(value);
  return (
    <div role="group" aria-label={L.accent} className={styles.swatches}>
      <button type="button" aria-label={L.noAccent} aria-pressed={value === null} className={cx(styles.swatch, styles.none)} onClick={() => onChange(null)} />
      {ACCENT_COLORS.map((color) => (
        <button key={color} type="button" aria-label={color} aria-pressed={value === color} className={styles.swatch} style={swatchStyle(color)} onClick={() => onChange(color)} />
      ))}
      <input
        type="color"
        aria-label={L.customAccent}
        title={L.customAccent}
        data-active={custom || undefined}
        className={cx(styles.swatch, styles.custom)}
        value={value ?? DEFAULT_CUSTOM_ACCENT}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
