import { View } from "react-native";

import FloatingWindow from "@/features/floating-chat/components/floating-window";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useIslandDrag } from "../../hooks/use-island-drag";
import { useIslandHost } from "../../hooks/use-island-host";
import { useIslandMorph } from "../../hooks/use-island-morph";
import { ISLAND_MERGE_SPAN } from "../../utils/constants";
import AttachTargetSheet from "../attach-target-sheet";
import CaptureSheet from "../capture-sheet";
import IslandCapsule from "../island-capsule";
import createStyles from "./styles";

/** Floating chat button: a draggable capsule docked to a screen edge that shows live work and opens into the chat. Mounted once, paired only. */
const IslandHost = () => {
  const { styles } = useThemeStyles(createStyles);
  const { button, window, ...island } = useIslandHost();
  const drag = useIslandDrag(button.dock, button.moveTo, !window.open);
  const morph = useIslandMorph(window.open, drag.x, drag.y, drag.lift, ISLAND_MERGE_SPAN);

  return (
    <>
      <View style={styles.layer} pointerEvents="box-none" testID="island-host">
        {button.visible ? (
          <IslandCapsule
            state={island.state}
            sharedCount={island.sharedCount}
            hasDraft={island.hasDraft}
            title={island.title}
            expanded={window.open}
            onPress={() => button.open()}
            gesture={drag.pan}
            style={morph.button}
            testID="island-capsule"
          />
        ) : null}
        {window.mounted ? (
          <FloatingWindow
            open={window.open}
            concealed={island.concealed}
            origin={{ progress: morph.progress, x: drag.x, y: drag.y }}
            onMinimize={window.minimize}
            onExpand={window.expand}
            onClose={window.close}
          />
        ) : null}
      </View>
      <CaptureSheet />
      <AttachTargetSheet />
    </>
  );
};

export default IslandHost;
