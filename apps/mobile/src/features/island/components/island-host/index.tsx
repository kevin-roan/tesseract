import { Pressable, View } from "react-native";
import Animated from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useBackdropFade } from "../../hooks/use-backdrop-fade";
import { useIslandDrag } from "../../hooks/use-island-drag";
import { useIslandHost } from "../../hooks/use-island-host";
import { useIslandMorph } from "../../hooks/use-island-morph";
import { ISLAND_COPY } from "../../utils/constants";
import AttachTargetSheet from "../attach-target-sheet";
import CaptureSheet from "../capture-sheet";
import IslandCapsule from "../island-capsule";
import IslandPanel from "../island-panel";
import createStyles from "./styles";

/** Floating in-app Dynamic Island: a draggable capsule docked to a screen edge that opens into the live-work panel. Mounted once, paired only. */
const IslandHost = () => {
  const { styles } = useThemeStyles(createStyles);
  const island = useIslandHost();
  const backdrop = useBackdropFade(island.expanded);
  const drag = useIslandDrag(island.dock, island.moveTo, !island.expanded);
  const morph = useIslandMorph(island.expanded, drag.x, drag.y, drag.lift, island.panelHeight);

  return (
    <>
      {island.visible ? (
        <View style={styles.layer} pointerEvents="box-none" testID="island-host">
          <Animated.View pointerEvents={island.expanded ? "auto" : "none"} style={[styles.backdrop, backdrop]}>
            {island.expanded ? (
              <Pressable style={styles.fill} onPress={island.collapse} accessibilityRole="button" accessibilityLabel={ISLAND_COPY.dismiss} />
            ) : null}
          </Animated.View>
          <IslandCapsule
            state={island.state}
            sharedCount={island.sharedCount}
            hasDraft={island.hasDraft}
            title={island.title}
            expanded={island.expanded}
            onPress={island.toggle}
            gesture={drag.pan}
            style={morph.capsule}
            testID="island-capsule"
          />
          {island.expanded ? (
            <IslandPanel
              state={island.state}
              sharedCount={island.sharedCount}
              hasDraft={island.hasDraft}
              stopping={island.stopping}
              width={morph.panelWidth}
              height={morph.panelHeight}
              items={island.items}
              focused={island.focused}
              onFocus={island.focus}
              openTarget={island.openTarget}
              onOpen={island.open}
              onStop={island.stop}
              onCapture={island.capture}
              onAttach={island.attachShared}
              onCollapse={island.collapse}
              style={morph.panel}
              testID="island-panel"
            />
          ) : null}
        </View>
      ) : null}
      <CaptureSheet />
      <AttachTargetSheet />
    </>
  );
};

export default IslandHost;
