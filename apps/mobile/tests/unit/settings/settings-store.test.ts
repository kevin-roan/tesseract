import { DEFAULT_THEME } from "@tesseract/protocol/themes";

import { useSettingsStore } from "@/features/settings/store/settings-store";
import { DEFAULT_STT_PROVIDER, SETTINGS_STORE_NAME } from "@/features/settings/utils/constants";

import { __dump as dumpKvStore, __reset as resetKvStore, __seed as seedKvStore } from "../../mocks/expo-sqlite-kv-store";

const saved = (sttProvider: string) => JSON.stringify({ state: { sttProvider }, version: 2 });

beforeEach(() => {
  resetKvStore();
  useSettingsStore.setState({ sttProvider: DEFAULT_STT_PROVIDER, islandPlacement: "bottomRight", islandDock: { edge: "right", offset: 1 }, liveActivity: true, appearance: "dark" });
});

describe("useSettingsStore", () => {
  it("defaults to Gemini transcription", () => {
    expect(DEFAULT_STT_PROVIDER).toBe("gemini");
    expect(useSettingsStore.getState().sttProvider).toBe("gemini");
  });

  it("persists the chosen speech-to-text provider", async () => {
    useSettingsStore.getState().setSttProvider("native");
    expect(useSettingsStore.getState().sttProvider).toBe("native");
    await Promise.resolve();
    expect(JSON.parse(dumpKvStore()[SETTINGS_STORE_NAME]).state).toEqual({ sttProvider: "native", islandPlacement: "bottomRight", islandDock: { edge: "right", offset: 1 }, liveActivity: true, shakeToChat: true, floatOverApps: false, floatingFrame: null, incognito: false, terminalView: "custom", appearance: "dark", darkTheme: DEFAULT_THEME.dark, lightTheme: DEFAULT_THEME.light });
  });

  it("restores a saved provider and ignores an unknown one", async () => {
    seedKvStore(SETTINGS_STORE_NAME, saved("native"));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState().sttProvider).toBe("native");

    useSettingsStore.setState({ sttProvider: "gemini" });
    seedKvStore(SETTINGS_STORE_NAME, saved("openai"));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState().sttProvider).toBe("gemini");
  });

  it("persists the island position and live activity choice, ignoring bad values", async () => {
    useSettingsStore.getState().setIslandPlacement("topLeft");
    useSettingsStore.getState().setLiveActivity(false);
    await Promise.resolve();
    expect(JSON.parse(dumpKvStore()[SETTINGS_STORE_NAME]).state).toMatchObject({ islandPlacement: "topLeft", liveActivity: false });

    seedKvStore(SETTINGS_STORE_NAME, JSON.stringify({ state: { islandPlacement: "middle", liveActivity: "yes" }, version: 2 }));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState()).toMatchObject({ islandPlacement: "topLeft", liveActivity: false });
  });

  it("moves the orb to a picked corner and keeps a dragged edge dock, ignoring bad docks", async () => {
    useSettingsStore.getState().setIslandPlacement("topLeft");
    expect(useSettingsStore.getState().islandDock).toEqual({ edge: "left", offset: 0 });

    useSettingsStore.getState().setIslandDock({ edge: "top", offset: 0.4 });
    await Promise.resolve();
    expect(JSON.parse(dumpKvStore()[SETTINGS_STORE_NAME]).state).toMatchObject({ islandDock: { edge: "top", offset: 0.4 } });

    seedKvStore(SETTINGS_STORE_NAME, JSON.stringify({ state: { islandDock: { edge: "middle", offset: 2 } }, version: 2 }));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState().islandDock).toEqual({ edge: "top", offset: 0.4 });
  });

  it("persists the floating chat choices, ignoring bad values", async () => {
    const frame = { x: 10, y: 20, width: 320, height: 400 };
    useSettingsStore.getState().setShakeToChat(false);
    useSettingsStore.getState().setFloatingFrame(frame);
    useSettingsStore.getState().toggleIncognito();
    await Promise.resolve();
    expect(JSON.parse(dumpKvStore()[SETTINGS_STORE_NAME]).state).toMatchObject({ shakeToChat: false, floatingFrame: frame, incognito: true });

    seedKvStore(SETTINGS_STORE_NAME, JSON.stringify({ state: { shakeToChat: "no", floatOverApps: 1, floatingFrame: { x: 1 }, incognito: null }, version: 2 }));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState()).toMatchObject({ shakeToChat: false, floatOverApps: false, floatingFrame: frame, incognito: true });
    useSettingsStore.setState({ shakeToChat: true, floatingFrame: null, incognito: false });
  });

  it("turns the Live Activity off once for installs that saved the old default, then keeps the choice", async () => {
    seedKvStore(SETTINGS_STORE_NAME, JSON.stringify({ state: { sttProvider: "native", liveActivity: true }, version: 1 }));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState()).toMatchObject({ sttProvider: "native", liveActivity: false });
    useSettingsStore.getState().setLiveActivity(true);
    await Promise.resolve();
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState().liveActivity).toBe(true);
  });
});
