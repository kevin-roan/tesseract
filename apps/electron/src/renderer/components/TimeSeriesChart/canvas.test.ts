import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useThemeSignature } from "./canvas";

describe("useThemeSignature", () => {
  const originalFonts = Object.getOwnPropertyDescriptor(document, "fonts");
  afterEach(() => {
    delete document.documentElement.dataset.interfaceFont;
    if (originalFonts) Object.defineProperty(document, "fonts", originalFonts);
    else Reflect.deleteProperty(document, "fonts");
  });

  it("changes with the interface font", async () => {
    document.documentElement.dataset.interfaceFont = "inter";
    const { result } = renderHook(useThemeSignature);
    const before = result.current;
    act(() => {
      document.documentElement.dataset.interfaceFont = "google-sans-flex";
    });
    await waitFor(() => expect(result.current).not.toBe(before));
  });

  it("changes when a font finishes loading", () => {
    const fonts = Object.assign(new EventTarget(), { status: "loaded" });
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
    const { result } = renderHook(useThemeSignature);
    const before = result.current;
    act(() => {
      fonts.dispatchEvent(new Event("loadingdone"));
    });
    expect(result.current).not.toBe(before);
  });
});
