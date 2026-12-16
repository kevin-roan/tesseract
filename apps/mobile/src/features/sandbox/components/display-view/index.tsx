import { MonitorIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";

import { useDisplayScreen } from "../../hooks/use-display-screen";
import { useSandboxNavigation } from "../../hooks/use-sandbox-navigation";
import { DISPLAY_COPY } from "../../utils/display";
import BrowserSheet from "../browser-sheet";
import DisplayStage from "../display-stage";
import RemoteSurface from "../remote-surface";
import WindowsSheet from "../windows-sheet";

const DisplayView = () => {
  const nav = useSandboxNavigation();
  const screen = useDisplayScreen();
  const { display } = screen;
  const { session, outage } = display;

  if (outage || (display.statusError !== null && !session.url)) {
    return (
      <Screen
        scroll={false}
        header={
          <Header
            title={DISPLAY_COPY.title}
            subtitle={[display.badge.label, display.subtitle].filter(Boolean).join(" · ")}
            tone={display.badge.tone}
            onBack={nav.back}
            actions={display.headerActions}
          />
        }
      >
        <EmptyState
          icon={MonitorIcon}
          loading={outage ? display.rechecking : false}
          title={outage?.title ?? DISPLAY_COPY.unreachable}
          message={outage?.message ?? display.statusError ?? undefined}
          actionLabel={outage ? DISPLAY_COPY.recheck : DISPLAY_COPY.retry}
          onAction={display.recheck}
        />
      </Screen>
    );
  }

  return (
    <DisplayStage
      fullscreen={screen.fullscreen}
      exitFullscreen={screen.exitFullscreenAction}
      safeArea={screen.safeArea}
      toolbar={{
        title: DISPLAY_COPY.title,
        subtitle: display.subtitle,
        status: display.badge,
        onBack: nav.back,
        actions: screen.barActions,
        onLayout: screen.onBarLayout,
      }}
    >
      <RemoteSurface
        title={DISPLAY_COPY.title}
        url={session.url}
        origin={session.origin}
        isLoading={session.isLoading || display.statusLoading}
        error={session.error}
        surfaceRef={session.surfaceRef}
        onMessage={session.handleMessage}
        onLoad={session.handleLoad}
        onError={session.handleError}
        onTerminate={session.handleTerminate}
        onReconnect={session.reconnect}
      />
      <BrowserSheet visible={screen.browser.visible} onClose={screen.browser.close} />
      <WindowsSheet visible={screen.windows.visible} onClose={screen.windows.close} />
    </DisplayStage>
  );
};

export default DisplayView;
