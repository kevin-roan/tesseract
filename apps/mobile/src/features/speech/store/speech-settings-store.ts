import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { listStorage } from "@/features/sandbox/store/list-storage";

import type { SpeechSettings } from "../types";
import { DEFAULT_SPEECH_SETTINGS, SPEECH_STORE_NAME, SPEECH_STORE_VERSION } from "../utils/constants";
import { sanitizeSpeechSettings } from "../utils/settings";

export type SpeechSettingsStore = SpeechSettings & {
  update: (patch: Partial<SpeechSettings>) => void;
  reset: () => void;
};

const pick = ({ rate, pitch, volume, voiceId }: SpeechSettings): SpeechSettings => ({ rate, pitch, volume, voiceId });

export const useSpeechSettingsStore = create<SpeechSettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SPEECH_SETTINGS,
      update: (patch) => set((state) => sanitizeSpeechSettings({ ...pick(state), ...patch })),
      reset: () => set(DEFAULT_SPEECH_SETTINGS),
    }),
    {
      name: SPEECH_STORE_NAME,
      version: SPEECH_STORE_VERSION,
      storage: createJSONStorage(() => listStorage),
      partialize: (state): SpeechSettings => pick(state),
      merge: (persisted, current) => ({ ...current, ...sanitizeSpeechSettings((persisted ?? {}) as Partial<SpeechSettings>) }),
    },
  ),
);
