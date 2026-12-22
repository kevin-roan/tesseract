export interface ComboboxOption<T extends string = string> {
  id: T;
  label: string;
}

export function filterOptions<T extends string>(options: readonly ComboboxOption<T>[], query: string): readonly ComboboxOption<T>[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return options.filter((option) => words.every((word) => option.label.toLowerCase().includes(word)));
}
