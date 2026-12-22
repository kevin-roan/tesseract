import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../../../shared/defaults";
import { overrideIpcFixtures } from "../../../fixtures/registry";
import { renderWithProviders } from "../../../test/render";
import { VOICE } from "../constants";
import { recorderApi, resetVoice, useVoiceStore } from "../session";
import { useComposerVoice } from "./use-composer-voice";
import { useVoiceHotkey } from "./use-voice-hotkey";

function Host() {
  useVoiceHotkey();
  return <output>{useComposerVoice("", () => undefined).micShortcut}</output>;
}

const CHORD = { key: "d", code: "KeyD", ctrlKey: true, altKey: true };

describe("useVoiceHotkey", () => {
  let restore: () => void;
  const stop = vi.fn(async () => ({ blob: new Blob([]), mimeType: "audio/webm", durationMs: 0 }));
  beforeEach(() => {
    resetVoice();
    stop.mockClear();
    vi.spyOn(recorderApi, "start").mockResolvedValue({ stop, cancel: vi.fn() });
    restore = overrideIpcFixtures({ app: { settings: () => ({ ...DEFAULT_SETTINGS, keybindings: { voiceDictate: [{ keys: "Ctrl+Alt+D", when: "" }] } }) } });
  });
  afterEach(() => {
    restore();
    resetVoice();
    vi.restoreAllMocks();
  });

  it("records while the configured chord is held and stops when one of its keys is released", async () => {
    const { container } = renderWithProviders(<Host />);
    await waitFor(() => expect(container.textContent).toBe("Hold Space or Ctrl+Alt+D"));
    fireEvent.keyDown(window, { key: " ", code: "Space", altKey: true });
    expect(useVoiceStore.getState().phase).toBe("idle");

    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    await act(async () => void fireEvent.keyDown(window, CHORD));
    expect(useVoiceStore.getState().phase).toBe("recording");
    now.mockReturnValue(VOICE.holdMs);
    await act(async () => void fireEvent.keyUp(window, { key: "Control", code: "ControlLeft" }));
    expect(stop).toHaveBeenCalledOnce();
    expect(useVoiceStore.getState().phase).toBe("idle");
  });
});
