import type { ThemeId, ThemePalette } from "../../../shared/themes";
import { RadioIndicator } from "../RadioRows";
import { swatchHues, swatchStyle } from "./swatch";
import { useThemePicker } from "./use-theme-picker";
import styles from "./ThemePicker.module.css";

export interface ThemePickerProps {
  themes: readonly ThemePalette[];
  value: ThemeId;
  onSelect(id: ThemeId): void;
  label: string;
  busy?: boolean;
}

export function ThemePicker({ themes, value, onSelect, label, busy = false }: ThemePickerProps) {
  const { select, onArrow } = useThemePicker(themes, value, onSelect, busy);
  return (
    <div className={styles.grid} role="radiogroup" aria-label={label} aria-busy={busy || undefined}>
      {themes.map((theme) => {
        const id = theme.id as ThemeId;
        const checked = id === value;
        return (
          <div
            key={id}
            role="radio"
            aria-checked={checked}
            aria-label={theme.name}
            aria-disabled={busy || undefined}
            tabIndex={checked ? 0 : -1}
            className={styles.card}
            data-checked={checked || undefined}
            onClick={() => select(id)}
            onKeyDown={(event) => {
              if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                select(id);
                return;
              }
              onArrow(event, id);
            }}
          >
            <div className={styles.preview} style={swatchStyle(theme)} aria-hidden>
              <div className={styles.sidebar}>
                <span className={styles.sideLine} data-active />
                <span className={styles.sideLine} />
                <span className={styles.sideLine} />
              </div>
              <div className={styles.main}>
                <span className={styles.titleLine} />
                <span className={styles.bodyLine} />
                <div className={styles.panel}>
                  <span className={styles.pill} />
                  <span className={styles.bodyLine} data-short />
                </div>
                <div className={styles.hues}>
                  {swatchHues(theme).map((hue, index) => (
                    <span key={index} className={styles.hue} style={{ background: hue }} />
                  ))}
                </div>
              </div>
            </div>
            <div className={styles.footer}>
              <RadioIndicator checked={checked} />
              <span className={styles.name}>{theme.name}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
