import { describe, expect, it } from "vitest";
import { applySettingsPatch, clampSidebarWidth, settingsFromConfig, stepZoom, zoomForWindow, zoomPatch } from "./settings";

describe("settings", () => {
  it("steps zoom like the GTK app", () => {
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1, -1)).toBe(0.9);
    expect(stepZoom(2, 1)).toBe(2);
    expect(stepZoom(0.67, -1)).toBe(0.67);
    expect(stepZoom(1.5, 0)).toBe(1);
  });

  it("keeps a separate zoom for each kind of window", () => {
    const main = applySettingsPatch({}, zoomPatch(settingsFromConfig({}), "main", 1.5));
    expect(main).toEqual({ zoom: 1.5 });
    expect(zoomForWindow(settingsFromConfig(main), "float")).toBe(1);
    const both = applySettingsPatch(main, zoomPatch(settingsFromConfig(main), "float", 0.8));
    const settings = settingsFromConfig(applySettingsPatch(both, zoomPatch(settingsFromConfig(both), "chat", 1.25)));
    expect(zoomForWindow(settings, "main")).toBe(1.5);
    expect(zoomForWindow(settings, "float")).toBe(0.8);
    expect(zoomForWindow(settings, "preview")).toBe(0.8);
    expect(zoomForWindow(settings, "chat")).toBe(1.25);
    expect(settingsFromConfig({ windowZoom: { float: 9, chat: "big" } }).windowZoom).toEqual({ float: 2 });
    expect(settingsFromConfig({ windowZoom: [1] }).windowZoom).toEqual({});
  });

  it("clamps the sidebar width and ignores non-numbers", () => {
    expect(clampSidebarWidth(100)).toBe(200);
    expect(clampSidebarWidth(900)).toBe(420);
    expect(clampSidebarWidth(true)).toBe(244);
  });

  it("reads and writes the GTK keys", () => {
    const data = applySettingsPatch({ url: "x" }, { hostShellAutostart: true, appearance: "light" });
    expect(data).toEqual({ url: "x", host_shell_autostart: true, appearance: "light" });
    expect(settingsFromConfig(data)).toMatchObject({ appearance: "light", hostShellAutostart: true, zoom: 1 });
  });

  it("stores the interface and code fonts and falls back on unknown ids", () => {
    expect(settingsFromConfig({})).toMatchObject({ interfaceFont: "google-sans-flex", codeFont: "geist-mono" });
    const data = applySettingsPatch({}, { interfaceFont: "inter", codeFont: "fira-code" });
    expect(data).toEqual({ interfaceFont: "inter", codeFont: "fira-code" });
    expect(settingsFromConfig(data)).toMatchObject({ interfaceFont: "inter", codeFont: "fira-code" });
    expect(settingsFromConfig({ interfaceFont: "comic", codeFont: 4 })).toMatchObject({ interfaceFont: "google-sans-flex", codeFont: "geist-mono" });
  });

  it("stores Claude chat titles as a boolean that defaults to on", () => {
    expect(settingsFromConfig({}).claudeChatTitles).toBe(true);
    expect(settingsFromConfig({ claudeChatTitles: "no" }).claudeChatTitles).toBe(true);
    const data = applySettingsPatch({}, { claudeChatTitles: false });
    expect(data).toEqual({ claudeChatTitles: false });
    expect(settingsFromConfig(data).claudeChatTitles).toBe(false);
  });

  it("stores Vim mode and the keymap, dropping malformed bindings", () => {
    expect(settingsFromConfig({})).toMatchObject({ vimMode: false, vimEscape: "jk", keyPrefix: "Ctrl+N", keyLeader: "Space", keybindings: {} });
    const data = applySettingsPatch({}, { vimMode: true, vimEscape: "", keyPrefix: "", keybindings: { palette: [{ keys: "Alt+P", when: "" }], refresh: [] } });
    expect(settingsFromConfig(data)).toMatchObject({ vimMode: true, vimEscape: "", keyPrefix: "", keybindings: { palette: [{ keys: "Alt+P", when: "" }], refresh: [] } });
    expect(settingsFromConfig({ vimEscape: "j", keyPrefix: "Ctrl+N x", keyLeader: 3, keybindings: { palette: [{ keys: "  Prefix   p " }, { when: "x" }, 4], quit: "Q" } })).toMatchObject({
      vimEscape: "jk",
      keyPrefix: "Ctrl+N",
      keyLeader: "Space",
      keybindings: { palette: [{ keys: "Prefix p", when: "" }] },
    });
    expect(settingsFromConfig({ keybindings: [] }).keybindings).toEqual({});
  });

  it("stores incognito as a boolean that defaults to off", () => {
    expect(settingsFromConfig({}).incognito).toBe(false);
    expect(settingsFromConfig({ incognito: "yes" }).incognito).toBe(false);
    const data = applySettingsPatch({}, { incognito: true });
    expect(data).toEqual({ incognito: true });
    expect(settingsFromConfig(data).incognito).toBe(true);
  });

  it("stores the iOS Simulator switch under host_shell_ios", () => {
    const data = applySettingsPatch({}, { hostShellIos: true });
    expect(data).toEqual({ host_shell_ios: true });
    expect(settingsFromConfig(data).hostShellIos).toBe(true);
    expect(settingsFromConfig({ host_shell_ios: "1" }).hostShellIos).toBe(false);
  });

  it("stores the Tesseract Network mode of the host shell under host_tailnet", () => {
    expect(settingsFromConfig({}).hostTailnet).toBe("auto");
    expect(applySettingsPatch({}, { hostTailnet: "off" })).toEqual({ host_tailnet: "off" });
    expect(settingsFromConfig({ host_tailnet: "on" }).hostTailnet).toBe("on");
    expect(settingsFromConfig({ host_tailnet: "maybe" }).hostTailnet).toBe("auto");
  });

  it("stores the optional features as a normalised list under features", () => {
    expect(settingsFromConfig({}).features).toBe("");
    expect(applySettingsPatch({}, { features: "sandbox" })).toEqual({ features: "sandbox" });
    expect(settingsFromConfig({ features: " Sandbox, nope " }).features).toBe("sandbox");
    expect(settingsFromConfig({ features: true }).features).toBe("");
  });
});
