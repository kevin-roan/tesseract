import { ArrowsClockwiseIcon, CheckCircleIcon, WifiSlashIcon, type Icon } from "phosphor-react-native";

import type { ConnectionPhase } from "../types";

export const PHASE_ICONS: Record<ConnectionPhase, Icon> = {
  offline: WifiSlashIcon,
  reconnecting: ArrowsClockwiseIcon,
  connected: CheckCircleIcon,
};
