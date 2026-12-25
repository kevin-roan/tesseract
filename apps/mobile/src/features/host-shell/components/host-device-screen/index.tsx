import { View } from "react-native";
import Animated from "react-native-reanimated";

import DisplayStage from "@/features/sandbox/components/display-stage";
import RemoteSurface from "@/features/sandbox/components/remote-surface";
import { useStageKeyboardStyle } from "@/features/sandbox/hooks/use-stage-keyboard-style";

import { useHostDeviceScreen } from "../../hooks/use-host-device-screen";
import type { HostDeviceKind } from "../../types";
import DeviceToolbar from "../device-toolbar";
import styles from "./styles";

export type HostDeviceScreenProps = {
  kind: HostDeviceKind;
};

const HostDeviceScreen = ({ kind }: HostDeviceScreenProps) => {
  const screen = useHostDeviceScreen(kind);
  const { page, keyboard } = screen;
  const keyboardStyle = useStageKeyboardStyle(keyboard.open, screen.fullscreen, screen.safeArea.bottom);

  return (
    <DisplayStage
      fullscreen={screen.fullscreen}
      fullscreenActions={screen.fullscreenActions}
      safeArea={screen.safeArea}
      toolbar={{
        title: screen.title,
        subtitle: screen.subtitle,
        status: screen.badge,
        onBack: screen.nav.back,
        actions: screen.barActions,
        onLayout: screen.onBarLayout,
      }}
    >
      <Animated.View style={[styles.fill, keyboardStyle]}>
        <View style={styles.fill}>
          <RemoteSurface
            title={screen.title}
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
        {screen.showToolbar ? <DeviceToolbar actions={screen.toolActions} safeArea={screen.safeArea} raised={keyboard.open} /> : null}
      </Animated.View>
    </DisplayStage>
  );
};

export default HostDeviceScreen;
