import Animated from "react-native-reanimated";

import { useSpin } from "../../hooks/use-spin";
import type { ConnectionPhase } from "../../types";
import { ISLAND_SPIN_MS, PHASE_COLORS, PHASE_ICON_SIZE } from "../../utils/constants";
import { PHASE_ICONS } from "../../utils/icons";

export type PhaseIconProps = { phase: ConnectionPhase; size?: number };

/** The phase glyph in its tone; it turns while reconnecting. */
const PhaseIcon = ({ phase, size = PHASE_ICON_SIZE }: PhaseIconProps) => {
  const spin = useSpin(phase === "reconnecting", ISLAND_SPIN_MS);
  const IconComponent = PHASE_ICONS[phase];
  return (
    <Animated.View style={spin}>
      <IconComponent size={size} weight={phase === "connected" ? "fill" : "bold"} color={PHASE_COLORS[phase]} />
    </Animated.View>
  );
};

export default PhaseIcon;
