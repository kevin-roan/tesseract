import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useAppCommands } from "../app/commands";
import { useIncognitoRoot } from "../app/incognito";
import { ConnectionBanner, DirectAccessNotice, GlobalLayer, PageOutlet } from "../app/feedback";
import { ResizeHandle } from "../components/ResizeHandle";
import { SplitView } from "../components/SplitView";
import { ToastHost } from "../components/Toast";
import { useInboxDesktopNotifications } from "../features/agents/hooks/use-inbox-desktop-notifications";
import { useMachineScopeRefresh } from "../features/machines";
import { useVerdictEvents } from "../features/verdicts/hooks/use-verdict-events";
import { useVoiceHost } from "../features/voice";
import { PreferencesDialog } from "../pages/preferences/PreferencesDialog";
import { useBackdrop } from "./hooks/use-backdrop";
import { useCollapsed, useForcedPane } from "./hooks/use-collapsed";
import { useShellCommands } from "./hooks/use-shell-commands";
import { useSidebarVisibility } from "./hooks/use-sidebar-visibility";
import { useSidebarWidth } from "./hooks/use-sidebar-width";
import { DeviceDock } from "./DeviceDock";
import { ShellDialogs } from "./ShellDialogs";
import { ShellPageHeader } from "./ShellPageHeader";
import { ShellSidebar } from "./ShellSidebar";
import styles from "./Shell.module.css";

export function Shell() {
  useAppCommands();
  useShellCommands();
  useIncognitoRoot();
  useMachineScopeRefresh();
  useInboxDesktopNotifications();
  useVerdictEvents();
  useVoiceHost();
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
        sidebar={<ShellSidebar collapsed={collapsed} />}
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
        <div className={styles.body}>
          <div className={styles.page}>
            <PageOutlet />
          </div>
          <DeviceDock />
        </div>
      </SplitView>
      <PreferencesDialog />
      <ShellDialogs />
      <GlobalLayer />
      <ToastHost />
    </>
  );
}
