import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { filterOptions, type ComboboxOption } from "./model";

export function useCombobox<T extends string>(options: readonly ComboboxOption<T>[], value: T | null, onChange: (id: T | null) => void) {
  const listRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.id === value);
  const [query, setQuery] = useState(selected?.label ?? "");
  const [open, setOpen] = useState(!selected);
  const [active, setActive] = useState(0);
  const matches = open ? filterOptions(options, query) : [];
  const index = Math.min(active, matches.length - 1);

  useEffect(() => {
    listRef.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const type = (next: string) => {
    setQuery(next);
    setActive(0);
    setOpen(true);
    if (value !== null) onChange(null);
  };
  const pick = (option: ComboboxOption<T>) => {
    setQuery(option.label);
    setOpen(false);
    onChange(option.id);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const option = matches[index];
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (matches.length > 0) setActive((index + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
    } else if (event.key === "Enter" && open && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (option) pick(option);
    }
  };

  return { listRef, query, open, matches, index, type, pick, onKeyDown };
}
