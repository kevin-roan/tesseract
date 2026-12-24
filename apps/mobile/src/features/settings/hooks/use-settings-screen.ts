import { useState } from "react";
import { router, type Href } from "expo-router";

import { useAccountEntry } from "@/features/account/hooks/use-account-entry";
import { isAccountServiceConfigured } from "@/features/account/utils/config";
import { useClaudeAccountEntry } from "@/features/claude-account/hooks/use-claude-account-entry";
import { useHostEntry } from "@/features/host-shell/hooks/use-host-entry";
import { useNetworkEntry } from "@/features/network/hooks/use-network-entry";
import { useProvidersEntry } from "@/features/providers/hooks/use-providers-entry";
import { useReadAloudEntry } from "@/features/speech/hooks/use-read-aloud-entry";
import { TAB_ROUTES } from "@/features/shell/utils/tabs";

import { SETTINGS_COPY } from "../utils/constants";
import { usePreferences } from "./use-preferences";

type PickerId = "inputMode" | "islandPlacement";

export function useSettingsScreen() {
  const prefs = usePreferences();
  const [picker, setPicker] = useState<PickerId | null>(null);
  const [shown, setShown] = useState<PickerId>("inputMode");
  const accountEntry = useAccountEntry();
  const networkEntry = useNetworkEntry();
  const account = isAccountServiceConfigured() ? accountEntry : networkEntry;
  const claude = useClaudeAccountEntry();
  const providers = useProvidersEntry();
  const host = useHostEntry();
  const readAloud = useReadAloudEntry();

  const labels: Record<PickerId, string> = {
    inputMode: SETTINGS_COPY.inputModeLabel,
    islandPlacement: SETTINGS_COPY.islandPlacementLabel,
  };
  const rowFor = (id: PickerId) => ({
    title: labels[id],
    value: prefs[id].options.find((option) => option.id === prefs[id].selectedId)?.label,
    onPress: () => {
      setShown(id);
      setPicker(id);
    },
  });

  return {
    back: () => (router.canGoBack() ? router.back() : router.replace(TAB_ROUTES.machine as Href)),
    account,
    claude,
    providers,
    host,
    voice: prefs.voice,
    readAloud,
    about: prefs.about,
    liveActivity: prefs.liveActivity,
    shakeToChat: prefs.shakeToChat,
    floatOverApps: prefs.floatOverApps,
    appearance: prefs.appearance,
    inputMode: rowFor("inputMode"),
    islandPlacement: rowFor("islandPlacement"),
    picker: {
      visible: picker !== null,
      title: labels[shown],
      items: prefs[shown].options.map((option) => ({ ...option, selected: option.id === prefs[shown].selectedId })),
      onSelect: prefs[shown].select,
      onClose: () => setPicker(null),
    },
  };
}
