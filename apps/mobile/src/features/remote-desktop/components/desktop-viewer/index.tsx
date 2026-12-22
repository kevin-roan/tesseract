import { KeyboardAvoidingView, Platform, View } from "react-native";

import { useBannerSpace } from "@/components/ui/banner/use-banner-space";
import DisplayStage from "@/features/sandbox/components/display-stage";
import RemoteSurface from "@/features/sandbox/components/remote-surface";

import { useDesktopViewer } from "../../hooks/use-desktop-viewer";
import DesktopKeyBar from "../desktop-key-bar";
import DesktopToolbar from "../desktop-toolbar";
import QualityIcon from "../quality-icon";
import styles from "./styles";

export type DesktopViewerProps = { source: string; viewOnly: boolean };

const DesktopViewer = ({ source, viewOnly }: DesktopViewerProps) => {
  const viewer = useDesktopViewer(source, viewOnly);
  const bannerSpace = useBannerSpace();
  const { page, keyboard } = viewer;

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
      {/* No behavior on iOS: even disabled, "padding" overrides our paddingBottom with 0. */}
      <KeyboardAvoidingView
        style={[styles.fill, Platform.OS === "ios" && { paddingBottom: viewer.keyboardInset }]}
        behavior={Platform.OS === "ios" ? undefined : "padding"}
        enabled={Platform.OS !== "ios"}
        keyboardVerticalOffset={bannerSpace}
      >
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
            bottomInset={viewer.keyBarInset}
          />
        ) : viewer.showToolbar ? (
          <DesktopToolbar {...viewer.toolbar} safeArea={viewer.safeArea} />
        ) : null}
      </KeyboardAvoidingView>
    </DisplayStage>
  );
};

export default DesktopViewer;
