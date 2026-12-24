import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../../../shared/defaults";
import { overrideIpcFixtures } from "../../../fixtures/registry";
import { renderRoutes } from "../../../test/render";
import ReadAloudPreferences from "./ReadAloudPreferences";

const restores: (() => void)[] = [];
afterEach(() => restores.splice(0).forEach((restore) => restore()));

describe("ReadAloudPreferences", () => {
  it("saves the picked voice", async () => {
    const updateSettings = vi.fn((patch: object) => ({ ...DEFAULT_SETTINGS, ...patch }));
    restores.push(overrideIpcFixtures({ app: { settings: () => DEFAULT_SETTINGS, updateSettings } }));
    renderRoutes([{ path: "*", element: <ReadAloudPreferences /> }], "/");
    const voice = await screen.findByRole("button", { name: "Voice" });
    expect(voice.textContent).toBe("System default");
    await waitFor(() => {
      if (!screen.queryByRole("listbox")) fireEvent.click(voice);
      expect(screen.getByRole("option", { name: "German · de" })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("option", { name: "German · de" }));
    await waitFor(() => expect(updateSettings).toHaveBeenCalledWith({ readAloudVoice: "de" }));
  });

  it("says what to install when the computer can't speak", async () => {
    const voices = () => Promise.reject(new Error("Install the espeak-ng package"));
    restores.push(overrideIpcFixtures({ speech: { voices } }));
    renderRoutes([{ path: "*", element: <ReadAloudPreferences /> }], "/");
    expect(await screen.findByText(/espeak-ng/)).toBeTruthy();
  });
});
