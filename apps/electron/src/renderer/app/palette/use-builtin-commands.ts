import { useMemo } from "react";
import type { Appearance } from "../../../shared/runtime";
import { THEMES, type ThemeId } from "../../../shared/themes";
import { ipc } from "../../lib/ipc";
import { useConnectionActions, useHostRuntime, useSandboxUi } from "../connection";
import { useNavigateTo, usePreferencesRoute } from "../navigation";
import { pagesFor } from "../registry/pages";
import { themePatch, useScheme } from "../scheme";
import { preferencesSectionsFor } from "../registry/preferences";
import { useSettings, useUpdateSettings } from "../settings";
import { useShortcutKeys } from "../shortcuts/use-keymap";
import { runKeyCommand } from "../shortcuts/command-bus";
import { SHORTCUTS } from "../shortcuts/constants";
import { keyContextValues } from "../shortcuts/context";
import { useShortcutActions, zoomWindow } from "../shortcuts/use-shortcut-actions";
import { CHAT_COMMANDS, SHELL_COMMANDS } from "./constants";
import { PALETTE_LABELS as L } from "./labels";
import type { PaletteCommand } from "./types";

const APPEARANCES: readonly Appearance[] = ["system", "light", "dark"];
const ignore = () => undefined;

export function useBuiltinCommands(): PaletteCommand[] {
  const navigateTo = useNavigateTo();
  const { openPreferences } = usePreferencesRoute();
  const connection = useConnectionActions();
  const host = useHostRuntime();
  const sandboxUi = useSandboxUi();
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const appearance = settings.appearance;
  const scheme = useScheme();
  const { mutate } = updateSettings;
  const shortcut = useShortcutKeys();

  const fallback = useShortcutActions();
  const { chatOpen, terminalOpen } = keyContextValues();

  return useMemo(() => {
    const G = L.groups;
    const navigation: PaletteCommand[] = pagesFor(host, sandboxUi).map((page) => ({
      id: `page:${page.id}`,
      title: L.goTo(page.title),
      group: G.navigation,
      icon: page.icon,
      keywords: [page.id, page.title],
      run: () => navigateTo(page.id),
    }));
    const actions: PaletteCommand[] = [
      {
        id: "action:new-conversation",
        title: L.newConversation,
        group: G.actions,
        icon: "compose",
        keywords: L.keywords.newConversation,
        shortcut: shortcut("newConversation"),
        run: () => navigateTo("agents", { new: true }),
      },
      {
        id: "action:refresh",
        title: L.refresh,
        group: G.actions,
        icon: "refresh",
        keywords: L.keywords.refresh,
        shortcut: shortcut("refresh"),
        run: () => connection.refresh(),
      },
      {
        id: "action:rediscover",
        title: L.rediscover,
        group: G.actions,
        icon: "docker",
        keywords: L.keywords.rediscover,
        run: () => void connection.rediscover().catch(ignore),
      },
      {
        id: "action:setup-wizard",
        title: L.setupWizard,
        group: G.actions,
        icon: "whats-new",
        keywords: L.keywords.setupWizard,
        run: () => void ipc.window.openOnboarding().catch(ignore),
      },
    ];
    const keyCommands: PaletteCommand[] = [...SHELL_COMMANDS, ...CHAT_COMMANDS]
      .filter(({ needs }) => !needs || (needs === "chat" ? chatOpen : terminalOpen))
      .map(({ id, icon }) => ({
        id: `command:${id}`,
        title: SHORTCUTS[id].title,
        group: G.actions,
        icon,
        shortcut: shortcut(id),
        // The closing palette gives the keyboard back first; the command may then move it.
        run: () => void setTimeout(() => runKeyCommand(id) || fallback[id]?.()),
      }));
    const preferences: PaletteCommand[] = [
      {
        id: "settings:open",
        title: L.openSettings,
        group: G.settings,
        icon: "settings",
        keywords: L.keywords.settings,
        shortcut: shortcut("preferences"),
        run: () => openPreferences(),
      },
      ...preferencesSectionsFor(sandboxUi).map((section) => ({
        id: `settings:${section.id}`,
        title: L.settingsSection(section.title),
        group: G.settings,
        icon: section.icon,
        keywords: [...L.keywords.settings, section.id],
        run: () => openPreferences(section.id),
      })),
    ];
    const appearanceCommands: PaletteCommand[] = APPEARANCES.filter((value) => value !== appearance).map((value) => ({
      id: `appearance:${value}`,
      title: L.appearance[value],
      group: G.appearance,
      icon: "appearance",
      keywords: L.keywords.appearance,
      run: () => mutate({ appearance: value }),
    }));
    const themeCommands: PaletteCommand[] = THEMES.filter((theme) => theme.id !== scheme).map((theme) => ({
      id: `theme:${theme.id}`,
      title: L.theme(theme.name),
      group: G.appearance,
      icon: "appearance",
      keywords: [...L.keywords.theme, theme.mode],
      run: () => mutate(themePatch(theme.id as ThemeId, appearance)),
    }));
    const windowCommands: PaletteCommand[] = [
      { id: "window:zoom-in", title: L.zoomIn, group: G.window, icon: "add", keywords: L.keywords.zoom, shortcut: shortcut("zoomIn"), run: () => zoomWindow(1) },
      { id: "window:zoom-out", title: L.zoomOut, group: G.window, icon: "minus", keywords: L.keywords.zoom, shortcut: shortcut("zoomOut"), run: () => zoomWindow(-1) },
      { id: "window:zoom-reset", title: L.zoomReset, group: G.window, icon: "fit", keywords: L.keywords.zoom, shortcut: shortcut("zoomReset"), run: () => zoomWindow(0) },
      { id: "window:close", title: L.closeWindow, group: G.window, icon: "close", shortcut: shortcut("hide"), run: () => void ipc.window.close().catch(ignore) },
      { id: "window:quit", title: L.quit, group: G.window, icon: "logout", keywords: L.keywords.quit, shortcut: shortcut("quit"), run: () => void ipc.app.quit().catch(ignore) },
    ];
    return [...navigation, ...actions, ...keyCommands, ...preferences, ...appearanceCommands, ...themeCommands, ...windowCommands];
  }, [host, appearance, scheme, connection, mutate, navigateTo, openPreferences, shortcut, fallback, chatOpen, terminalOpen]);
}
