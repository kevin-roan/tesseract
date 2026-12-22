import { useCallback } from "react";
import { INPUT_MODES, type InputMode } from "@tesseract/protocol";
import { themeById } from "@tesseract/protocol/themes";

import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useDisplayStore } from "@/features/sandbox/store/display-store";
import { dockCorner, isIslandPlacement } from "@/features/island/utils/placement";
import { useAppTheme } from "@/hooks/use-app-theme";

import { useSettingsStore } from "../store/settings-store";
import { INPUT_MODE_OPTIONS, ISLAND_PLACEMENT_OPTIONS, SETTINGS_COPY } from "../utils/constants";
import { useAboutEntry } from "./use-about-entry";
import { useFloatOverApps } from "./use-float-over-apps";
import { useSttProvider } from "./use-stt-provider";

const isInputMode = (value: string): value is InputMode => (INPUT_MODES as readonly string[]).includes(value);

export function usePreferences() {
  const nav = useSandboxNavigation();
  const about = useAboutEntry();
  const sttProvider = useSttProvider();
  const inputMode = useDisplayStore((state) => state.inputMode);
  const setInputMode = useDisplayStore((state) => state.setInputMode);
  const islandPlacement = useSettingsStore((state) => state.islandPlacement);
  const setIslandPlacement = useSettingsStore((state) => state.setIslandPlacement);
  const islandDock = useSettingsStore((state) => state.islandDock);
  const liveActivity = useSettingsStore((state) => state.liveActivity);
  const setLiveActivity = useSettingsStore((state) => state.setLiveActivity);
  const shakeToChat = useSettingsStore((state) => state.shakeToChat);
  const setShakeToChat = useSettingsStore((state) => state.setShakeToChat);
  const floatOverApps = useFloatOverApps();
  const { scheme } = useAppTheme();

  const selectIslandPlacement = useCallback(
    (id: string) => {
      if (isIslandPlacement(id)) setIslandPlacement(id);
    },
    [setIslandPlacement],
  );

  const selectInputMode = useCallback(
    (id: string) => {
      if (isInputMode(id)) setInputMode(id);
    },
    [setInputMode],
  );

  return {
    appearance: { title: SETTINGS_COPY.appearanceTitle, value: themeById(scheme).name, open: nav.appearance },
    voice: { title: SETTINGS_COPY.sttTitle, value: SETTINGS_COPY.sttProviderLabels[sttProvider], open: nav.voice },
    inputMode: { options: INPUT_MODE_OPTIONS, selectedId: inputMode, select: selectInputMode },
    islandPlacement: {
      options: ISLAND_PLACEMENT_OPTIONS,
      selectedId: islandPlacement === "hidden" ? islandPlacement : dockCorner(islandDock),
      select: selectIslandPlacement,
    },
    liveActivity: { value: liveActivity, set: setLiveActivity },
    shakeToChat: { value: shakeToChat, set: setShakeToChat },
    floatOverApps,
    about,
  };
}
