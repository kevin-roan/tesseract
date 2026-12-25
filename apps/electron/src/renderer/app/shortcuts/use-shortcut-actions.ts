import { useMemo } from "react";
import { useNavigate } from "react-router";
import type { ZoomDirection } from "../../../shared/contracts/window";
import type { WindowKind } from "../../../shared/runtime";
import { showToast } from "../../components/Toast";
import type { OpenShellParams } from "../../features/terminals/types";
import { ipc } from "../../lib/ipc";
import { useConnectionActions } from "../connection";
import { useNavigateTo, usePreferencesRoute } from "../navigation";
import { runtime } from "../runtime";
import { openConversationSearch, toggleCommandPalette } from "../palette/store";
import { useSettings, useUpdateSettings } from "../settings";
import type { ShortcutId } from "./constants";
import { SHORTCUT_LABELS } from "./labels";
import { announceZoom } from "./zoom-feedback";

/** What a command does when no part of the screen handles it (command-bus.ts). */
export type ShortcutActions = Partial<Record<ShortcutId, () => void>>;

/** Windows with one chat and no pages: navigating would replace the chat. */
const CHAT_WINDOWS: readonly WindowKind[] = ["chat", "float"];

const ignore = () => undefined;
const openFloating = () => void ipc.window.openFloating().catch(ignore);

export function zoomWindow(direction: ZoomDirection): void {
  ipc.window
    .zoom(direction)
    .then((zoom) => announceZoom(zoom, true))
    .catch(ignore);
}

export function useShortcutActions(): ShortcutActions {
  const navigate = useNavigate();
  const navigateTo = useNavigateTo();
  const { openPreferences } = usePreferencesRoute();
  const connection = useConnectionActions();
  const { sidebarHidden, vimMode } = useSettings();
  const { mutate } = useUpdateSettings();
  return useMemo(() => {
    const window: ShortcutActions = {
      palette: toggleCommandPalette,
      conversationSearch: () => openConversationSearch(),
      toggleVim: () => {
        mutate({ vimMode: !vimMode });
        showToast(vimMode ? SHORTCUT_LABELS.vimOff : SHORTCUT_LABELS.vimOn);
      },
      refresh: () => connection.refresh(),
      floatingChat: openFloating,
      zoomIn: () => zoomWindow(1),
      zoomOut: () => zoomWindow(-1),
      zoomReset: () => zoomWindow(0),
      hide: () => void ipc.window.close().catch(ignore),
      quit: () => void ipc.app.quit().catch(ignore),
    };
    if (CHAT_WINDOWS.includes(runtime.windowKind)) return { ...window, newConversation: openFloating };
    const shell = (openShell: OpenShellParams["openShell"]) => () => navigateTo("shell", { openShell } satisfies OpenShellParams);
    return {
      ...window,
      back: () => navigate(-1),
      forward: () => navigate(1),
      toggleSidebar: () => mutate({ sidebarHidden: !sidebarHidden }),
      goOverview: () => navigateTo("overview"),
      goInbox: () => navigateTo("inbox"),
      goChats: () => navigateTo("chats"),
      goBrain: () => navigateTo("brain"),
      goProjects: () => navigateTo("projects"),
      goIssues: () => navigateTo("issues"),
      goShell: () => navigateTo("shell"),
      goTerminals: () => navigateTo("terminals"),
      preferences: () => openPreferences(),
      keybindings: () => openPreferences("keybindings"),
      themes: () => openPreferences("appearance"),
      newConversation: () => navigateTo("agents", { new: true }),
      shellOpen: shell("open"),
      shellNew: shell("new"),
      terminalToggle: shell("open"),
      splitRight: shell("open"),
      splitDown: shell("open"),
    };
  }, [connection, mutate, navigate, navigateTo, openPreferences, sidebarHidden, vimMode]);
}
