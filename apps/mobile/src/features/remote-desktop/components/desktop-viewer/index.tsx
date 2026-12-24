import { Platform, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";

import DisplayStage from "@/features/sandbox/components/display-stage";
import RemoteSurface from "@/features/sandbox/components/remote-surface";
import { useKeyboardCover } from "@/hooks/use-keyboard-cover";

import { useDesktopViewer } from "../../hooks/use-desktop-viewer";
import DesktopKeyBar from "../desktop-key-bar";
import DesktopToolbar from "../desktop-toolbar";
import QualityIcon from "../quality-icon";
import styles from "./styles";

export type DesktopViewerProps = { source: string; viewOnly: boolean };

const DesktopViewer = ({ source, viewOnly }: DesktopViewerProps) => {
  const viewer = useDesktopViewer(source, viewOnly);
  const { page, keyboard, fullscreen, safeArea } = viewer;
  const cover = useKeyboardCover();
  // Fullscreen already stops short of the home indicator; the open key bar clears it until the keyboard does.
  const covered = fullscreen ? safeArea.bottom : 0;
  const resting = keyboard.open && !fullscreen && Platform.OS === "ios" ? safeArea.bottom : 0;
  const keyboardStyle = useAnimatedStyle(() => ({ paddingBottom: Math.max(resting, cover.get() - covered) }), [resting, covered]);

  return (
    <DisplayStage
      fullscreen={viewer.fullscreen}
      exitFullscreen={viewer.exitFullscreenAction}
      safeArea={viewer.safeArea}
      toolbar={{
        title: viewer.title,
        subtitle: viewer.subtitle,
        status: viewer.badge,
        accessory: viewer.quality ? <QualityIcon quality={viewer.quality} /> : null,
        onBack: viewer.onBack,
        actions: viewer.barActions,
        onLayout: viewer.onBarLayout,
      }}
    >
      <Animated.View style={[styles.fill, keyboardStyle]}>
        <View style={styles.fill}>
          <RemoteSurface
            title={viewer.title}
            url={page.url}
            origin={page.origin}
            isLoading={page.isLoading}
            error={page.error}
            surfaceRef={page.surfaceRef}
            onMessage={page.handleMessage}
            onLoad={page.handleLoad}
            onError={page.handleError}
            onTerminate={page.handleTerminate}
            onReconnect={page.reconnect}
          />
        </View>
        {keyboard.open ? (
          <DesktopKeyBar
            modifiers={keyboard.modifiers}
            keys={keyboard.keys}
            press={keyboard.press}
            hold={keyboard.hold}
            close={keyboard.close}
          />
        ) : viewer.showToolbar ? (
          <DesktopToolbar {...viewer.toolbar} safeArea={viewer.safeArea} />
        ) : null}
      </Animated.View>
    </DisplayStage>
  );
};

export default DesktopViewer;
