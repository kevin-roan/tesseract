import type { Icon } from "phosphor-react-native";

import type { ThemeColor } from "@/theme";

export type ComposerOption = {
  id: string;
  label: string;
  icon?: Icon;
  iconColor?: ThemeColor;
  /** Color dot on the icon. */
  accent?: string | null;
  description?: string;
  badge?: string;
  disabled?: boolean;
};

/** Lists longer than this get a search field. */
export const SEARCH_MIN_OPTIONS = 12;

/** Options with every word of `query` in their label, id or description. */
export function searchOptions(options: readonly ComposerOption[], query: string): readonly ComposerOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  return options.filter(({ id, label, description }) => {
    const text = `${label} ${id} ${description ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
