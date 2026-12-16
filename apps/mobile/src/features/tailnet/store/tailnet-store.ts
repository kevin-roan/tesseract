import type { TailnetStatus } from "@tesseract/protocol";
import { create } from "zustand";

import type { TailnetConfig } from "./tailnet-config-storage";

export type TailnetStore = {
  status: TailnetStatus | null;
  config: TailnetConfig | null;
  configLoaded: boolean;
  setStatus: (status: TailnetStatus | null) => void;
  setConfig: (config: TailnetConfig | null) => void;
  setConfigLoaded: (loaded: boolean) => void;
};

export const useTailnetStore = create<TailnetStore>((set) => ({
  status: null,
  config: null,
  configLoaded: false,
  setStatus: (status) => set({ status }),
  setConfig: (config) => set({ config }),
  setConfigLoaded: (configLoaded) => set({ configLoaded }),
}));
