import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useAppCommands } from "../app/commands";
import { useIncognitoRoot } from "../app/incognito";
import { ConnectionBanner, DirectAccessNotice, GlobalLayer, PageOutlet, pageKeyOf } from "../app/feedback";
import { useNavigateTo } from "../app/navigation";
import { ResizeHandle } from "../components/ResizeHandle";
import { SplitView } from "../components/SplitView";
import { ToastHost } from "../components/Toast";
import { useInboxDesktopNotifications } from "../features/agents/hooks/use-inbox-desktop-notifications";
import { useBrainEvents } from "../features/brain/hooks/use-brain-events";
import { useInboxEvents } from "../features/inbox/hooks/use-inbox-events";
import { BackgroundSpeech, useSpeechHost } from "../features/speech";
import { useVerdictEvents } from "../features/verdicts/hooks/use-verdict-events";
import { useVoiceHost } from "../features/voice";
import { PreferencesDialog } from "../pages/preferences/PreferencesDialog";
import { SharingBanner } from "../pages/remote-desktop/SharingBanner";
import { useBackdrop } from "./hooks/use-backdrop";
import { useChatSwitching } from "./hooks/use-chat-switching";
import { useCollapsed, useForcedPane } from "./hooks/use-collapsed";
import { useMachineSwitch } from "./hooks/use-machine-switch";
import { useOpenSpokenChat } from "./hooks/use-open-spoken-chat";
import { useShellCommands } from "./hooks/use-shell-commands";
import { useSidebarVisibility } from "./hooks/use-sidebar-visibility";
import { useSidebarWidth } from "./hooks/use-sidebar-width";
import { DeviceDock } from "./DeviceDock";
import { ShellDialogs } from "./ShellDialogs";
import { ShellPageHeader } from "./ShellPageHeader";
import { ShellSidebar } from "./ShellSidebar";
import styles from "./Shell.module.css";

const machineHome = (pathname: string) => `/${pageKeyOf(pathname)}`;

export function Shell() {
  useAppCommands();
  useShellCommands();
  useIncognitoRoot();
  const machineRevision = useMachineSwitch(machineHome);
  useInboxDesktopNotifications();
  useInboxEvents();
  useVerdictEvents();
  useBrainEvents();
  useVoiceHost();
  useSpeechHost();
  const openSpokenChat = useOpenSpokenChat();
  const navigateTo = useNavigateTo();
  useChatSwitching((runId) => navigateTo("agents", { runId }));
  const backdrop = useBackdrop();
  const collapsed = useCollapsed();
  const sidebar = useSidebarWidth();
  const visibility = useSidebarVisibility();
  const sidebarHidden = visibility.hidden && !collapsed;
  const forcedPane = useForcedPane();
  const { key } = useLocation();
  const [showContent, setShowContent] = useState(forcedPane !== "sidebar");
  const shownKey = useRef(key);
  useEffect(() => {
    if (shownKey.current === key) return;
    shownKey.current = key;
    setShowContent(true);
  }, [key]);
  return (
    <>
      <SplitView
        sidebar={<ShellSidebar key={machineRevision} collapsed={collapsed} />}
        sidebarWidth={sidebar.width}
        collapsed={collapsed}
        sidebarHidden={sidebarHidden}
        showContent={showContent}
        resizeHandle={<ResizeHandle width={sidebar.width} onResize={sidebar.onResize} onCommit={sidebar.onCommit} />}
      >
        <ShellPageHeader
          backdrop={backdrop}
          trafficLightInset={collapsed || sidebarHidden}
          onBack={collapsed ? () => setShowContent(false) : undefined}
          onShowSidebar={sidebarHidden ? visibility.show : undefined}
        />
        <ConnectionBanner />
        <DirectAccessNotice />
        <SharingBanner />
        <div className={styles.body}>
          <div className={styles.page}>
            <PageOutlet key={machineRevision} />
          </div>
          <DeviceDock />
        </div>
        {sidebarHidden || (collapsed && showContent) ? <BackgroundSpeech opener={openSpokenChat} /> : null}
      </SplitView>
      <PreferencesDialog />
      <ShellDialogs />
      <GlobalLayer />
      <ToastHost />
    </>
  );
}
