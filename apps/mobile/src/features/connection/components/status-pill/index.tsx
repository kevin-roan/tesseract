import { View } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { Durations } from "@/theme";

import type { ConnectionMotion } from "../../hooks/use-connection-motion";
import { useStatusPill } from "../../hooks/use-status-pill";
import type { ConnectionPhase } from "../../types";
import { longLabel } from "../../utils/content";
import PhaseIcon from "../phase-icon";
import createStyles from "./styles";

export type StatusPillProps = { top: number; motion: ConnectionMotion; phase: ConnectionPhase; name: string | null };

/** For screens without a Dynamic Island: a glowing pill that drops in just under the status bar. */
const StatusPill = ({ top, motion, phase, name }: StatusPillProps) => {
  const { styles } = useThemeStyles(createStyles);
  const pill = useStatusPill(motion);

  return (
    <View style={[styles.layer, { top }]} pointerEvents="none">
      <Animated.View style={[styles.pill, pill]}>
        <Animated.View key={phase} style={styles.phase} entering={FadeIn.duration(Durations.normal).reduceMotion(ReduceMotion.System)}>
          <PhaseIcon phase={phase} />
          <View style={styles.divider} />
          <Animated.Text style={styles.label} numberOfLines={1}>
            {longLabel(phase, name)}
          </Animated.Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

export default StatusPill;
