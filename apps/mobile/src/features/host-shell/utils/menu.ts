import type { MenuItem } from "@/components/ui/menu";

export type MenuOption = Pick<MenuItem, "id" | "label" | "icon" | "disabled"> & { description?: string };

export const menuItems = (options: readonly MenuOption[], selectedId: string | null): MenuItem[] =>
  options.map(({ description, ...option }) => ({ ...option, detail: description, selected: option.id === selectedId }));
