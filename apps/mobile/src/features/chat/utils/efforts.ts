import {
  CellSignalFullIcon,
  CellSignalHighIcon,
  CellSignalLowIcon,
  CellSignalMediumIcon,
  CellSignalNoneIcon,
  FireIcon,
  GaugeIcon,
  type Icon,
} from "phosphor-react-native";

import type { ThemeColor } from "@/theme";

import type { ComposerOption } from "./options";

export const DEFAULT_EFFORT_ID = "default";

export const EFFORT_SHEET = {
  title: "Select effort",
  footnote: "How much the model thinks before it answers. Higher is more thorough, but slower and uses more tokens.",
} as const;

export const EFFORT_NEEDS_MODEL_SHEET = {
  title: "Select effort",
  footnote: "Pick a model first: each OpenCode model has its own effort levels.",
} as const;

const DEFAULT_EFFORT_OPTION: ComposerOption = {
  id: DEFAULT_EFFORT_ID,
  label: "Default",
  description: "The effort the model is set to.",
  icon: GaugeIcon,
  iconColor: "textSecondary",
};

type EffortLook = { icon: Icon; iconColor: ThemeColor };

/** Cool to hot as the model thinks harder. */
const EFFORT_LOOKS: Readonly<Record<string, EffortLook>> = {
  none: { icon: CellSignalNoneIcon, iconColor: "textSecondary" },
  minimal: { icon: CellSignalNoneIcon, iconColor: "success" },
  low: { icon: CellSignalLowIcon, iconColor: "success" },
  medium: { icon: CellSignalMediumIcon, iconColor: "info" },
  high: { icon: CellSignalHighIcon, iconColor: "warning" },
  xhigh: { icon: CellSignalFullIcon, iconColor: "danger" },
  max: { icon: FireIcon, iconColor: "danger" },
};

/** The default and levels without a look of their own get the neutral gauge. */
export function effortLook(level: string): EffortLook {
  return EFFORT_LOOKS[level] ?? { icon: GaugeIcon, iconColor: "textSecondary" };
}

const EFFORT_LABELS: Readonly<Record<string, string>> = { xhigh: "Extra high" };

export function effortLabel(level: string): string {
  return EFFORT_LABELS[level] ?? level.charAt(0).toUpperCase() + level.slice(1);
}

export function effortOptions(levels: readonly string[]): ComposerOption[] {
  return [DEFAULT_EFFORT_OPTION, ...levels.map((level) => ({ id: level, label: effortLabel(level), ...effortLook(level) }))];
}
