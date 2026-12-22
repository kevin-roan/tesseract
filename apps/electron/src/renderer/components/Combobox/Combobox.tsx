import { useId } from "react";
import { TextField } from "../TextField";
import { Text } from "../Text";
import type { ComboboxOption } from "./model";
import { useCombobox } from "./use-combobox";
import styles from "./Combobox.module.css";

export interface ComboboxProps<T extends string = string> {
  options: readonly ComboboxOption<T>[];
  value: NoInfer<T> | null;
  onChange(id: NoInfer<T> | null): void;
  label: string;
  placeholder?: string;
  emptyLabel: string;
}

/** A text field that filters the options listed below it. */
export function Combobox<T extends string>({ options, value, onChange, label, placeholder, emptyLabel }: ComboboxProps<T>) {
  const listId = useId();
  const box = useCombobox(options, value, onChange);
  const optionId = (index: number) => `${listId}-${index}`;
  return (
    <div className={styles.combobox}>
      <TextField
        role="combobox"
        aria-label={label}
        aria-expanded={box.open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={box.open && box.index >= 0 ? optionId(box.index) : undefined}
        placeholder={placeholder}
        value={box.query}
        onChange={box.type}
        onKeyDown={box.onKeyDown}
      />
      {box.open ? (
        <div ref={box.listRef} id={listId} role="listbox" aria-label={label} className={styles.list}>
          {box.matches.map((option, index) => (
            <div
              key={option.id}
              id={optionId(index)}
              role="option"
              aria-selected={index === box.index}
              data-active={index === box.index || undefined}
              className={styles.option}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => box.pick(option)}
            >
              {option.label}
            </div>
          ))}
          {box.matches.length === 0 ? (
            <Text variant="caption" color="text-tertiary" className={styles.empty}>
              {emptyLabel}
            </Text>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
