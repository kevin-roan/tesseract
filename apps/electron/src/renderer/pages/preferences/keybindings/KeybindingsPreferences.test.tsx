import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AppSettings } from "../../../../shared/contracts/app";
import { DEFAULT_SETTINGS } from "../../../../shared/defaults";
import { overrideIpcFixtures } from "../../../fixtures/registry";
import { renderRoutes } from "../../../test/render";
import { PreferencesDialog } from "../PreferencesDialog";

let settings: AppSettings;
let patches: Partial<AppSettings>[];
let held: (() => void)[] | null;
let restore: () => void;

beforeAll(() => import("../connection/ConnectionPreferences").then(() => undefined));

beforeEach(() => {
  settings = DEFAULT_SETTINGS;
  patches = [];
  held = null;
  restore = overrideIpcFixtures({
    app: {
      settings: () => settings,
      updateSettings: async (patch) => {
        patches.push(patch);
        if (held) await new Promise<void>((resolve) => held?.push(resolve));
        settings = { ...settings, ...patch };
        return settings;
      },
    },
  });
});
afterEach(() => restore());

async function open() {
  renderRoutes([{ path: "*", element: <PreferencesDialog /> }], "/overview?preferences=keybindings");
  return within(await screen.findByRole("tabpanel", { name: "Keybindings" }));
}

const rows = async (title: string) => within(await screen.findByRole("tabpanel", { name: "Keybindings" })).findAllByRole("group", { name: title });
const row = async (title: string, index = 0) => within((await rows(title))[index]!);
const keysButton = async (title: string, index = 0) => (await row(title, index)).getByRole("button", { name: /Change keys$/ });
const press = (key: string, code: string, modifiers = {}) => fireEvent.keyDown(document.activeElement!, { key, code, ...modifiers });
const chooseIn = async (title: string, item: string, index = 0) => {
  fireEvent.click((await row(title, index)).getByRole("button", { name: `Actions for ${title}` }));
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
};

describe("KeybindingsPreferences", () => {
  it("turns Vim mode on and validates the insert mode escape", async () => {
    const panel = await open();
    fireEvent.click(await panel.findByRole("switch", { name: "Vim keys in text fields" }));
    await waitFor(() => expect(patches).toEqual([{ vimMode: true }]));
    const escape = panel.getByRole("textbox", { name: "Leave insert mode" });
    fireEvent.change(escape, { target: { value: "j" } });
    expect(panel.getByText(/^Use 2 or 3 characters/)).toBeTruthy();
    fireEvent.keyDown(escape, { key: "Enter" });
    fireEvent.change(escape, { target: { value: "jj" } });
    fireEvent.keyDown(escape, { key: "Enter" });
    await waitFor(() => expect(patches).toEqual([{ vimMode: true }, { vimEscape: "jj" }]));
  });

  it("records keys without closing the dialog, and resets them", async () => {
    await open();
    fireEvent.click(await keysButton("Sidebar: Toggle"));
    press("n", "KeyN", { ctrlKey: true });
    press("y", "KeyY");
    press("Backspace", "Backspace");
    press("o", "KeyO");
    press("Enter", "Enter");
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]?.keybindings?.toggleSidebar?.[0]).toEqual({ keys: "Prefix O", when: "!terminalFocus" });
    expect((await row("Sidebar: Toggle")).getByRole("img", { name: "Changed" })).toBeTruthy();

    fireEvent.click(await keysButton("Sidebar: Toggle"));
    press("x", "KeyX");
    press("Escape", "Escape");
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Record keys: Sidebar: Toggle" })).toBeNull();
    expect(patches).toHaveLength(1);

    await chooseIn("Sidebar: Toggle", "Reset to default");
    await waitFor(() => expect(patches.at(-1)).toEqual({ keybindings: {} }));
    press("Escape", "Escape");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Settings" })).toBeNull());
  });

  it("types keys as text and shows what is wrong with them", async () => {
    await open();
    await chooseIn("Go to: Issues", "Type keys…");
    const field = await screen.findByRole("textbox", { name: "Keys as text: Go to: Issues" });
    fireEvent.change(field, { target: { value: "Ctrl+Foo" } });
    expect(screen.getByRole("alert").textContent).toBe("Unknown key “Foo”");
    fireEvent.change(field, { target: { value: "Ctrl+K" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(() => expect(patches).toEqual([{ keybindings: { goIssues: [{ keys: "Ctrl+K", when: "" }] } }]));
    expect((await row("Go to: Issues")).getByText("Same keys as “Command Palette: Toggle”")).toBeTruthy();
    expect((await row("Command Palette: Toggle")).getByText("Same keys as “Go to: Issues”")).toBeTruthy();
  });

  it("changes the context from the presets and from an expression", async () => {
    await open();
    fireEvent.click((await row("Navigation: Back")).getByRole("button", { name: /when !terminalFocus/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "chatOpen" }));
    await waitFor(() => expect(patches.at(-1)).toEqual({ keybindings: { back: [{ keys: "CmdOrCtrl+[", when: "chatOpen" }] } }));

    fireEvent.click((await row("Navigation: Back")).getByRole("button", { name: /when chatOpen/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Custom…" }));
    const field = await screen.findByRole("textbox", { name: "When expression: Navigation: Back" });
    fireEvent.change(field, { target: { value: "chatOpen &&" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(patches).toHaveLength(1);
    expect(screen.getByRole("alert").textContent).toBe("Not a valid expression");
    fireEvent.change(field, { target: { value: "chatOpen || terminalOpen" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(() => expect(patches.at(-1)).toEqual({ keybindings: { back: [{ keys: "CmdOrCtrl+[", when: "chatOpen || terminalOpen" }] } }));
  });

  it("keeps edits that are made while another one is being saved", async () => {
    await open();
    await keysButton("Navigation: Back");
    held = [];
    await chooseIn("Navigation: Back", "Remove");
    await chooseIn("Navigation: Forward", "Remove");
    expect(await keysButton("Navigation: Back")).toHaveProperty("textContent", "Unassigned");
    expect(await keysButton("Navigation: Forward")).toHaveProperty("textContent", "Unassigned");
    await waitFor(() => expect(held).toHaveLength(1));
    await act(async () => held?.[0]?.());
    await waitFor(() => expect(held).toHaveLength(2));
    expect(await keysButton("Navigation: Forward")).toHaveProperty("textContent", "Unassigned");
    await act(async () => held?.[1]?.());
    await waitFor(() => expect(settings.keybindings).toEqual({ back: [], forward: [] }));
  });

  it("changes the prefix, refuses one that types text, and turns it off", async () => {
    await open();
    fireEvent.click(await keysButton("Prefix"));
    press("b", "KeyB");
    press("Enter", "Enter");
    expect(screen.getByRole("alert").textContent).toMatch(/^Use Ctrl, Alt/);
    press("b", "KeyB", { ctrlKey: true });
    press("Enter", "Enter");
    await waitFor(() => expect(patches).toEqual([{ keyPrefix: "Ctrl+B" }]));
    fireEvent.click((await row("Prefix")).getByRole("button", { name: "Turn off Prefix" }));
    await waitFor(() => expect(patches.at(-1)).toEqual({ keyPrefix: "" }));
    expect((await row("Go to: Chats")).getByText("Inactive while the prefix key is off")).toBeTruthy();
    fireEvent.click((await row("Prefix")).getByRole("button", { name: "Reset Prefix to the default" }));
    await waitFor(() => expect(patches.at(-1)).toEqual({ keyPrefix: "Ctrl+N" }));
  });

  it("filters the rows", async () => {
    const panel = await open();
    fireEvent.change(await panel.findByRole("searchbox", { name: "Search keybindings" }), { target: { value: "ctrl k" } });
    expect(panel.getAllByRole("button", { name: /Change keys$/ })).toHaveLength(2);
    fireEvent.change(panel.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(panel.getByText("No keybindings match")).toBeTruthy();
  });

  it("adds a keybinding", async () => {
    const panel = await open();
    fireEvent.click(await panel.findByRole("button", { name: "Add keybinding" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Add keybinding" }));
    fireEvent.change(dialog.getByRole("combobox", { name: "Command" }), { target: { value: "go issues" } });
    fireEvent.keyDown(dialog.getByRole("combobox", { name: "Command" }), { key: "Enter" });
    const submit = dialog.getByRole("button", { name: "Add keybinding" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(dialog.getByRole("button", { name: /^Keys: / }));
    press("i", "KeyI", { ctrlKey: true });
    press("Enter", "Enter");
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(patches).toEqual([{ keybindings: { goIssues: [{ keys: "Ctrl+I", when: "" }] } }]));
  });

  it("edits the overrides as JSON", async () => {
    const panel = await open();
    fireEvent.click(await panel.findByRole("button", { name: "Edit as JSON" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Keybindings JSON" }));
    const text = dialog.getByRole("textbox", { name: "Keybinding overrides" });
    const save = dialog.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    fireEvent.change(text, { target: { value: '{"nope":[]}' } });
    expect(save.disabled).toBe(true);
    expect(dialog.getByText("Unknown command “nope”")).toBeTruthy();
    fireEvent.change(text, { target: { value: '{"back":[]}' } });
    fireEvent.click(save);
    await waitFor(() => expect(patches).toEqual([{ keybindings: { back: [] } }]));
  });

  it("resets everything after a confirmation", async () => {
    settings = { ...DEFAULT_SETTINGS, vimMode: true, keyPrefix: "Ctrl+B", keybindings: { back: [] } };
    const panel = await open();
    fireEvent.click(await panel.findByRole("button", { name: "Reset all" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Reset all" }));
    await waitFor(() => expect(settings).toEqual({ ...DEFAULT_SETTINGS, vimMode: true }));
  });
});
