import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { useLocation } from "react-router";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { AppSettings } from "../../../shared/contracts/app";
import { DEFAULT_SETTINGS } from "../../../shared/defaults";
import { resetConnectionRuntime } from "../../app/connection";
import { useToastStore } from "../../components/Toast";
import { overrideIpcFixtures } from "../../fixtures";
import { SIGNED_OUT, TAILNET_NEEDS_LOGIN, TAILNET_RUNNING } from "../../fixtures/account/data";
import { serveHostController } from "../../test/host-controller";
import { renderRoutes } from "../../test/render";
import { PreferencesDialog } from "./PreferencesDialog";
import { nextSectionId } from "./use-preferences-dialog";

function Location() {
  return <output data-testid="location">{useLocation().search}</output>;
}

const routes = [
  {
    path: "*",
    element: (
      <>
        <PreferencesDialog />
        <Location />
      </>
    ),
  },
];

let restore: (() => void) | null = null;

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterAll(() => {
  MotionGlobalConfig.skipAnimations = false;
});

afterEach(() => {
  restore?.();
  restore = null;
  resetConnectionRuntime();
  useToastStore.setState({ queue: [] });
});

describe("nextSectionId", () => {
  it("moves through the sections and clamps at the ends", () => {
    expect(nextSectionId("connection", "ArrowDown")).toBe("account");
    expect(nextSectionId("appearance", "ArrowUp")).toBe("appearance");
    expect(nextSectionId("appearance", "End")).toBe("dynamic-island");
    expect(nextSectionId("stt", "Home")).toBe("appearance");
    expect(nextSectionId("stt", "x")).toBeNull();
  });
});

describe("PreferencesDialog", () => {
  it("opens on the requested section and switches from the nav", async () => {
    renderRoutes(routes, "/overview?preferences=appearance");
    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    expect(await within(dialog).findByText("Choose when Tesseract uses its light or dark theme.")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Appearance" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "Speech-to-text" }));
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("?preferences=stt"));
    expect(await screen.findByText("Resource usage")).toBeTruthy();
  });

  it("falls back to the first section and closes on Escape", async () => {
    restore = serveHostController();
    renderRoutes(routes, "/overview?preferences=nope");
    expect((await screen.findByRole("tab", { name: "Appearance" })).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByTestId("location").textContent).toBe("");
  });

  it("moves the selection with the arrow keys", async () => {
    renderRoutes(routes, "/overview?preferences=connection");
    const tab = await screen.findByRole("tab", { name: "Connection" });
    fireEvent.keyDown(tab, { key: "ArrowDown" });
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("?preferences=account"));
  });

  it("groups the sections in the sidebar", async () => {
    renderRoutes(routes, "/overview?preferences=appearance");
    const list = await screen.findByRole("tablist");
    expect(within(list).getByText("Connections")).toBeTruthy();
    expect(within(list).getByText("Devices")).toBeTruthy();
  });

  it("focuses the search with / and opens a setting from the results", async () => {
    renderRoutes(routes, "/overview?preferences=appearance");
    fireEvent.keyDown(await screen.findByRole("tab", { name: "Appearance" }), { key: "/" });
    const search = screen.getByRole("searchbox", { name: "Search settings" });
    expect(document.activeElement).toBe(search);
    await screen.findByRole("textbox", { name: "API URL", hidden: true });
    fireEvent.change(search, { target: { value: "api url" } });
    const results = screen.getByRole("group", { name: "Search results" });
    fireEvent.click(within(results).getByRole("button", { name: "API URL" }));
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("?preferences=connection"));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "API URL" }).closest("[data-revealed]")).toBeTruthy());
  });

  it("finds sections by keyword with Enter, and Escape clears the search before closing", async () => {
    renderRoutes(routes, "/overview?preferences=appearance");
    const search = await screen.findByRole("searchbox", { name: "Search settings" });
    fireEvent.change(search, { target: { value: "dictation" } });
    fireEvent.keyDown(search, { key: "Enter" });
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("?preferences=stt"));
    fireEvent.change(search, { target: { value: "zzzz" } });
    expect(screen.getByText("No settings found")).toBeTruthy();
    fireEvent.keyDown(search, { key: "Escape" });
    expect(await screen.findByRole("tablist")).toBeTruthy();
    fireEvent.keyDown(search, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows the profile photo in the sidebar and opens the account from it", async () => {
    const photo = "data:image/png;base64,cG5n";
    restore = overrideIpcFixtures({
      account: { state: () => SIGNED_OUT },
      tailnet: {
        state: () => ({ ...TAILNET_RUNNING, user: { ...TAILNET_RUNNING.user!, profilePicUrl: "https://pics.example/dev.png" } }),
        avatar: () => photo,
      },
    });
    renderRoutes(routes, "/overview?preferences=appearance");
    const profile = await screen.findByRole("button", { name: "Account: dev@example.com" });
    await waitFor(() => expect(profile.querySelector("img")?.getAttribute("src")).toBe(photo));
    fireEvent.click(profile);
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("?preferences=account"));
  });

  it("offers sign-in from the sidebar when signed out", async () => {
    restore = overrideIpcFixtures({ account: { state: () => SIGNED_OUT }, tailnet: { state: () => TAILNET_NEEDS_LOGIN } });
    renderRoutes(routes, "/overview?preferences=appearance");
    fireEvent.click(await screen.findByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("?preferences=account"));
  });

  it("saves the appearance only when it changes", async () => {
    const patches: Partial<AppSettings>[] = [];
    restore = overrideIpcFixtures({
      app: {
        settings: () => DEFAULT_SETTINGS,
        updateSettings: (patch) => {
          patches.push(patch);
          return { ...DEFAULT_SETTINGS, ...patch };
        },
      },
    });
    renderRoutes(routes, "/overview?preferences=appearance");
    const dark = await screen.findByRole("radio", { name: /^Dark/ });
    await waitFor(() => expect(dark.getAttribute("aria-checked")).toBe("true"));
    fireEvent.click(dark);
    fireEvent.click(screen.getByRole("radio", { name: /^Light/ }));
    await waitFor(() => expect(patches).toEqual([{ appearance: "light" }]));
    await waitFor(() => expect(screen.getByRole("radio", { name: /^Light/ }).getAttribute("aria-checked")).toBe("true"));
    fireEvent.click(screen.getByRole("radio", { name: "Gruvbox Dark" }));
    await waitFor(() => expect(patches.at(-1)).toEqual({ darkTheme: "gruvbox-dark", appearance: "dark" }));
  });

  it("loads the sandbox speech-to-text status and changes the profile", async () => {
    renderRoutes(routes, "/overview?preferences=stt");
    expect(await screen.findByText("whisper.cpp", {}, { timeout: 3000 })).toBeTruthy();
    const eco = screen.getByRole("radio", { name: /^Eco/ });
    expect(eco.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: /^Balanced/ }));
    expect(await screen.findByText("Speech-to-text set to Balanced")).toBeTruthy();
    expect(screen.getByRole("radio", { name: /^Balanced/ }).getAttribute("aria-checked")).toBe("true");
  });

  it("shows host Claude accounts with the first one expanded", async () => {
    renderRoutes(routes, "/overview?preferences=claude");
    expect(await screen.findByText("you@example.com · Example Org")).toBeTruthy();
    const expanders = screen.getByRole("tabpanel", { name: "Claude" }).querySelectorAll("[aria-expanded]");
    expect([...expanders].map((node) => node.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
    expect(screen.queryByText("work@example.com · Example Work")).toBeNull();
  });

  it("refuses to save an invalid connection", async () => {
    renderRoutes(routes, "/overview?preferences=connection");
    const url = await screen.findByRole("textbox", { name: "API URL" });
    fireEvent.change(url, { target: { value: "not a url" } });
    fireEvent.click(screen.getByRole("button", { name: "Save & connect" }));
    expect(await screen.findByText("Enter a valid http(s) URL and a token")).toBeTruthy();
  });

  it("opens phone pairing from the connection section", async () => {
    renderRoutes(routes, "/overview?preferences=connection");
    fireEvent.click(await screen.findByRole("button", { name: "Show QR…" }));
    expect(await screen.findByText("Pair a device")).toBeTruthy();
  });
});
