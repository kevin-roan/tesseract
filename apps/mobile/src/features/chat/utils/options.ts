import type { Icon } from "phosphor-react-native";

export type ComposerOption = {
  id: string;
  label: string;
  icon?: Icon;
  description?: string;
  badge?: string;
  disabled?: boolean;
};
