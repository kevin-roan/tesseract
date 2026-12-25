import type { ReactNode } from "react";
import type { SemanticColor } from "../../theme/colors";
import type { IconName } from "../../theme/icons";

export interface ChoiceOption<T extends string = string> {
  id: T;
  label: string;
  icon?: IconName;
  iconColor?: SemanticColor;
  disabled?: boolean;
}

/** A button on every option that unfolds more about it below, without picking it. */
export interface ChoiceDetails<T extends string = string> {
  icon: IconName;
  label(option: ChoiceOption<T>): string;
  render(id: T): ReactNode;
}

export function resolveChoice<T extends string>(options: readonly ChoiceOption<T>[], value: T | null | undefined): T | null {
  if (value !== null && value !== undefined && options.some((option) => option.id === value)) return value;
  return options[0]?.id ?? null;
}

export function choiceLabel<T extends string>(options: readonly ChoiceOption<T>[], id: T | null): string {
  return options.find((option) => option.id === id)?.label ?? "";
}
