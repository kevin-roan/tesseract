import { View } from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { NotchesIcon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import { useWindowBack } from "../../hooks/use-window-back";
import { WindowDragContext } from "../../hooks/use-window-drag";
import { useWindowFrame, type WindowOrigin } from "../../hooks/use-window-frame";
import { FLOATING_CHAT_COPY } from "../../utils/constants";
import FloatingChat, { type FloatingChatProps } from "../floating-chat";
import createStyles from "./styles";

export type FloatingWindowProps = Omit<FloatingChatProps, "host" | "leave"> & {
  /** Minimized windows stay mounted, so drafts and queued replies survive. */
  open: boolean;
  /** Out of sight for a moment, e.g. while the screen under it is captured. */
  concealed?: boolean;
  origin: WindowOrigin;
};

/** The floating chat inside the app: a card over any screen that leaves the rest of the screen usable. */
const FloatingWindow = ({ open, concealed = false, origin, ...chat }: FloatingWindowProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const shown = open && !concealed;
  const { drag, resize, style, content, leave } = useWindowFrame(shown, origin);
  useWindowBack(shown, chat.onMinimize);

  return (
    <Animated.View
      style={[styles.window, style, concealed && styles.concealed]}
      pointerEvents={shown ? "auto" : "none"}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      testID="floating-window"
    >
      <GestureHandlerRootView style={styles.clip}>
        <Animated.View style={[styles.content, content]}>
          <WindowDragContext.Provider value={drag}>
            <FloatingChat host="app" leave={leave} {...chat} />
          </WindowDragContext.Provider>
          <GestureDetector gesture={resize}>
            <View style={styles.resize} collapsable={false} accessible accessibilityLabel={FLOATING_CHAT_COPY.resize}>
              <NotchesIcon size={IconSize.xs} color={theme.colors.textTertiary} />
            </View>
          </GestureDetector>
        </Animated.View>
      </GestureHandlerRootView>
    </Animated.View>
  );
};

export default FloatingWindow;
