import type { FontFace } from "../../../shared/fonts";
import { RadioIndicator } from "../RadioRows";
import { useFontPicker } from "./use-font-picker";
import styles from "./FontPicker.module.css";

export interface FontPickerProps<T extends string = string> {
  fonts: readonly FontFace<T>[];
  value: NoInfer<T>;
  onSelect(id: NoInfer<T>): void;
  label: string;
  sample: string;
  busy?: boolean;
}

export function FontPicker<T extends string = string>({ fonts, value, onSelect, label, sample, busy = false }: FontPickerProps<T>) {
  const { select, onArrow } = useFontPicker<T>(fonts, value, onSelect, busy);
  return (
    <div className={styles.grid} role="radiogroup" aria-label={label} aria-busy={busy || undefined}>
      {fonts.map((font) => {
        const checked = font.id === value;
        return (
          <div
            key={font.id}
            role="radio"
            aria-checked={checked}
            aria-label={font.name}
            aria-disabled={busy || undefined}
            tabIndex={checked ? 0 : -1}
            className={styles.card}
            data-checked={checked || undefined}
            onClick={() => select(font.id)}
            onKeyDown={(event) => {
              if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                select(font.id);
                return;
              }
              onArrow(event, font.id);
            }}
          >
            <div className={styles.sample} style={{ fontFamily: font.stack }} aria-hidden>
              {sample}
            </div>
            <div className={styles.footer}>
              <RadioIndicator checked={checked} />
              <span className={styles.name}>{font.name}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
