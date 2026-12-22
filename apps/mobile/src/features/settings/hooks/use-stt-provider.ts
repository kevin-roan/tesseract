import { isDictationAvailable } from "@/features/voice/services/dictation";

import { useSettingsStore } from "../store/settings-store";
import { DEFAULT_STT_PROVIDER } from "../utils/constants";

export const useSttProvider = () =>
  useSettingsStore(({ sttProvider }) => (sttProvider === "apple" && !isDictationAvailable() ? DEFAULT_STT_PROVIDER : sttProvider));

export const useSetSttProvider = () => useSettingsStore((state) => state.setSttProvider);
