import { CheckCircleIcon, InfoIcon, WarningCircleIcon, WarningIcon, type Icon } from "phosphor-react-native";

import type { Tone } from "./tone";

export const ToneIcons: Record<Tone, Icon> = {
  neutral: InfoIcon,
  info: InfoIcon,
  success: CheckCircleIcon,
  warning: WarningIcon,
  danger: WarningCircleIcon,
};
