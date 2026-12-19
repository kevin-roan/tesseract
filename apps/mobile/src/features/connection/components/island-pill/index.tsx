import { View } from "react-native";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { Durations } from "@/theme";

import type { ConnectionMotion } from "../../hooks/use-connection-motion";
import { useIslandPill } from "../../hooks/use-island-pill";
import type { ConnectionPhase, IslandFrame } from "../../types";
import { shortLabel } from "../../utils/content";
import PhaseIcon from "../phase-icon";
import createStyles from "./styles";

export type IslandPillProps = { frame: IslandFrame; motion: ConnectionMotion; phase: ConnectionPhase };

/** Wraps the hardware Dynamic Island: the icon sits left of the cutout, a short label right of it. */
const IslandPill = ({ frame, motion, phase }: IslandPillProps) => {
  const { styles } = useThemeStyles(createStyles);
  const island = useIslandPill(frame, motion);
  const radius = island.frame.height / 2;

  return (
    <View style={[styles.layer, { top: island.frame.top }]} pointerEvents="none">
      <Animated.View style={[styles.pill, { height: island.frame.height, borderRadius: radius }, island.pill]}>
        <Animated.View style={[styles.content, island.content]}>
          <Animated.View
            key={phase}
            style={styles.phase}
            entering={FadeIn.duration(Durations.normal).reduceMotion(ReduceMotion.System)}
            exiting={FadeOut.duration(Durations.fast).reduceMotion(ReduceMotion.System)}
          >
            <View style={[styles.leading, { width: island.frame.side }]}>
              <PhaseIcon phase={phase} />
            </View>
            <View style={[styles.trailing, { width: island.frame.side }]}>
              <Animated.Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                {shortLabel(phase)}
              </Animated.Text>
            </View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

export default IslandPill;
