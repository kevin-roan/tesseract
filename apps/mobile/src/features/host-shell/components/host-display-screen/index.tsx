import DisplayStage from "@/features/sandbox/components/display-stage";
import RemoteSurface from "@/features/sandbox/components/remote-surface";

import { useHostDisplayScreen } from "../../hooks/use-host-display-screen";

const HostDisplayScreen = () => {
  const screen = useHostDisplayScreen();
  const { page } = screen;

  return (
    <DisplayStage
      fullscreen={screen.fullscreen}
      exitFullscreen={screen.exitFullscreenAction}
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
    </DisplayStage>
  );
};

export default HostDisplayScreen;
