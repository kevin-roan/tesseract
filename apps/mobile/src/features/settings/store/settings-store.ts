import { resolveThemeId, type ThemeId } from "@tesseract/protocol/themes";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { Frame } from "@/features/floating-chat/types";
import { isFrame } from "@/features/floating-chat/utils/frame";
import type { IslandPlacement, OrbDock } from "@/features/island/types";
import { DEFAULT_ISLAND_DOCK, DEFAULT_ISLAND_PLACEMENT } from "@/features/island/utils/constants";
import { cornerDock, isIslandPlacement, isOrbDock } from "@/features/island/utils/placement";
import { listStorage } from "@/features/sandbox/store/list-storage";

import type { AppearancePreference, SpeechEngine, TerminalView } from "../types";
import { DEFAULT_THEME_CHOICE, isAppearancePreference, themePatch, type AppearanceSettings } from "../utils/appearance";
import { DEFAULT_APPEARANCE, DEFAULT_LIVE_ACTIVITY, DEFAULT_STT_PROVIDER, SETTINGS_STORE_NAME, SETTINGS_STORE_VERSION } from "../utils/constants";
import { isSpeechEngine } from "../utils/stt";

type SettingsPrefs = {
  sttProvider: SpeechEngine;
  islandPlacement: IslandPlacement;
  islandDock: OrbDock;
  liveActivity: boolean;
  /** Shaking the phone opens or minimizes the floating chat. */
  shakeToChat: boolean;
  /** Android: the chat bubble over other apps. */
  floatOverApps: boolean;
  /** Where the floating chat was left; `null` until it is moved. */
  floatingFrame: Frame | null;
  /** Hides project names, chat titles and the computer in the floating chat. */
  incognito: boolean;
  terminalView: TerminalView;
} & AppearanceSettings;

export type SettingsStore = SettingsPrefs & {
  setSttProvider: (sttProvider: SpeechEngine) => void;
  setIslandPlacement: (islandPlacement: IslandPlacement) => void;
  setIslandDock: (islandDock: OrbDock) => void;
  setLiveActivity: (liveActivity: boolean) => void;
  setShakeToChat: (shakeToChat: boolean) => void;
  setFloatOverApps: (floatOverApps: boolean) => void;
  setFloatingFrame: (floatingFrame: Frame) => void;
  toggleIncognito: () => void;
  setTerminalView: (terminalView: TerminalView) => void;
  setAppearance: (appearance: AppearancePreference) => void;
  setTheme: (theme: ThemeId) => void;
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      sttProvider: DEFAULT_STT_PROVIDER,
      islandPlacement: DEFAULT_ISLAND_PLACEMENT,
      islandDock: DEFAULT_ISLAND_DOCK,
      liveActivity: DEFAULT_LIVE_ACTIVITY,
      shakeToChat: true,
      floatOverApps: false,
      floatingFrame: null,
      incognito: false,
      terminalView: "custom",
      appearance: DEFAULT_APPEARANCE,
      ...DEFAULT_THEME_CHOICE,
      setSttProvider: (sttProvider) => set({ sttProvider }),
      setIslandPlacement: (islandPlacement) =>
        set(islandPlacement === "hidden" ? { islandPlacement } : { islandPlacement, islandDock: cornerDock(islandPlacement) }),
      setIslandDock: (islandDock) => set({ islandDock }),
      setLiveActivity: (liveActivity) => set({ liveActivity }),
      setShakeToChat: (shakeToChat) => set({ shakeToChat }),
      setFloatOverApps: (floatOverApps) => set({ floatOverApps }),
      setFloatingFrame: (floatingFrame) => set({ floatingFrame }),
      toggleIncognito: () => set((state) => ({ incognito: !state.incognito })),
      setTerminalView: (terminalView) => set({ terminalView }),
      setAppearance: (appearance) => set({ appearance }),
      setTheme: (theme) => set(({ appearance }) => themePatch(theme, appearance)),
    }),
    {
      name: SETTINGS_STORE_NAME,
      version: SETTINGS_STORE_VERSION,
      storage: createJSONStorage(() => listStorage),
      partialize: ({ sttProvider, islandPlacement, islandDock, liveActivity, shakeToChat, floatOverApps, floatingFrame, incognito, terminalView, appearance, darkTheme, lightTheme }): SettingsPrefs => ({
        sttProvider,
        islandPlacement,
        islandDock,
        liveActivity,
        shakeToChat,
        floatOverApps,
        floatingFrame,
        incognito,
        terminalView,
        appearance,
        darkTheme,
        lightTheme,
      }),
      /** Version 1 saved the Live Activity as on without anyone choosing it. */
      migrate: (persisted, version) =>
        (version < 2 ? { ...(persisted as Partial<SettingsPrefs> | null), liveActivity: DEFAULT_LIVE_ACTIVITY } : persisted) as SettingsStore,
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<SettingsPrefs>;
        return {
          ...current,
          ...(isSpeechEngine(saved.sttProvider) ? { sttProvider: saved.sttProvider } : {}),
          ...(isIslandPlacement(saved.islandPlacement) ? { islandPlacement: saved.islandPlacement } : {}),
          ...(isOrbDock(saved.islandDock) ? { islandDock: saved.islandDock } : {}),
          ...(typeof saved.liveActivity === "boolean" ? { liveActivity: saved.liveActivity } : {}),
          ...(typeof saved.shakeToChat === "boolean" ? { shakeToChat: saved.shakeToChat } : {}),
          ...(typeof saved.floatOverApps === "boolean" ? { floatOverApps: saved.floatOverApps } : {}),
          ...(isFrame(saved.floatingFrame) ? { floatingFrame: saved.floatingFrame } : {}),
          ...(typeof saved.incognito === "boolean" ? { incognito: saved.incognito } : {}),
          ...(saved.terminalView === "custom" || saved.terminalView === "system" ? { terminalView: saved.terminalView } : {}),
          ...(isAppearancePreference(saved.appearance) ? { appearance: saved.appearance } : {}),
          darkTheme: resolveThemeId(saved.darkTheme, "dark"),
          lightTheme: resolveThemeId(saved.lightTheme, "light"),
        };
      },
    },
  ),
);
