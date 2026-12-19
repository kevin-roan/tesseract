import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useConnectionMotion } from "../../hooks/use-connection-motion";
import { useConnectionPhase } from "../../hooks/use-connection-phase";
import { useIslandFrame } from "../../hooks/use-island-frame";
import { longLabel } from "../../utils/content";
import { BAR_GAP } from "../../utils/constants";
import IslandPill from "../island-pill";
import StatusPill from "../status-pill";
import styles from "./styles";

/**
 * App-wide connection state: red with no internet, yellow while the computer is reached again, a green beat once it is
 * back, then it folds away. Wraps the Dynamic Island where there is one, else drops a pill under the status bar.
 */
const ConnectionIsland = () => {
  const { phase, name } = useConnectionPhase();
  const motion = useConnectionMotion(phase);
  const frame = useIslandFrame();
  const { top } = useSafeAreaInsets();
  const shown = motion.shown;

  if (!shown) return null;
  return (
    <View
      style={styles.layer}
      pointerEvents="none"
      accessible={phase !== null}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={longLabel(shown, name)}
      testID="connection-island"
    >
      {frame ? (
        <IslandPill frame={frame} motion={motion} phase={shown} />
      ) : (
        <StatusPill top={top + BAR_GAP} motion={motion} phase={shown} name={name} />
      )}
    </View>
  );
};

export default ConnectionIsland;
