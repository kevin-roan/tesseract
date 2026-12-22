import { View } from "react-native";

import RemoteSurface from "@/features/sandbox/components/remote-surface";

import { useFloatingLayout } from "../../hooks/use-floating-layout";
import { useFloatingScreen } from "../../hooks/use-floating-screen";
import type { FloatingScreenTarget } from "../../types";
import ScreenBubble from "../screen-bubble";
import ScreenCover from "../screen-cover";
import ScreenHeader from "../screen-header";
import ScreenWindow from "../screen-window";
import styles from "./styles";

export type FloatingScreenProps = { target: FloatingScreenTarget; concealed: boolean };

/** One floating session: the window, and the bubble it minimizes into with the page still running. */
const FloatingScreen = ({ target, concealed }: FloatingScreenProps) => {
  const { page, header, cover, open, aspect, ...screen } = useFloatingScreen(target);
  const layout = useFloatingLayout(open, concealed, aspect);

  return (
    <View style={[styles.layer, concealed && styles.concealed]} pointerEvents="box-none" testID="floating-screen-host">
      {concealed ? null : (
        <ScreenBubble name={header.name} badge={header.badge} hidden={open} onPress={screen.restore} onClose={screen.close} {...layout.bubble} />
      )}
      <ScreenWindow shown={open && !concealed} header={<ScreenHeader {...header} />} {...layout.window}>
        {page.url ? (
          <RemoteSurface
            title={header.name}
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
        ) : null}
        {cover ? <ScreenCover cover={cover} onReconnect={screen.reconnect} /> : null}
      </ScreenWindow>
    </View>
  );
};

export default FloatingScreen;
