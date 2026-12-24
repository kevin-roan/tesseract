import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useSearchParams } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectionController, resetConnectionRuntime } from "../../../app/connection";
import { ToastHost } from "../../../components/Toast";
import { providerFixture } from "../../../fixtures/providers/data";
import { skipMotionDuringTests } from "../../../onboarding/shell/test-motion";
import { renderRoutes } from "../../../test/render";
import { PREFERENCES_TOAST_SCOPE } from "../constants";
import ProvidersPreferences from "./ProvidersPreferences";

skipMotionDuringTests();

function Page() {
  const [search] = useSearchParams();
  return (
    <>
      <output data-testid="section">{search.get("preferences")}</output>
      <ProvidersPreferences />
      <ToastHost scope={PREFERENCES_TOAST_SCOPE} />
    </>
  );
}

const scenario = (name: string) => window.history.replaceState(null, "", `/?scenario=${name}`);
const saved = (id: string) => providerFixture.get().providers.find((provider) => provider.id === id);
const type = (label: string | RegExp, value: string, within_ = screen as Pick<typeof screen, "getByLabelText">) =>
  fireEvent.change(within_.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getAllByRole<HTMLButtonElement>("button", { name: "Save" }).find((button) => !button.disabled)!);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

async function open(name?: RegExp) {
  renderRoutes([{ path: "*", element: <Page /> }], "/overview?preferences=providers");
  const list = await screen.findByRole("navigation", { name: "Providers" });
  await waitFor(() => expect(connectionController().state.status).toBe("online"));
  if (name) fireEvent.click(within(list).getByRole("button", { name }));
  return list;
}

describe("ProvidersPreferences", () => {
  beforeEach(() => {
    providerFixture.reset();
    resetConnectionRuntime();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetConnectionRuntime();
    window.history.replaceState(null, "", "/");
  });

  it("lists every provider with its status and opens the picked one", async () => {
    const list = await open();
    for (const status of ["Ready · Claude Max", "Signed out", "Off", "Not installed", "Ready · API key"]) expect(within(list).getByText(status)).toBeTruthy();
    expect(screen.getByRole("article", { name: "Claude" })).toBeTruthy();
    fireEvent.click(within(list).getByRole("button", { name: /^Codex v/ }));
    expect(screen.getByRole("article", { name: "Codex" })).toBeTruthy();
    expect(screen.getByText("codex login")).toBeTruthy();
    fireEvent.click(within(list).getByRole("button", { name: /^Cursor/ }));
    expect(screen.getByText("curl https://cursor.com/install -fsS | bash")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Copy command" })).toHaveLength(1);
  });

  it("links Claude to its accounts page", async () => {
    await open();
    click("Open Claude settings");
    await waitFor(() => expect(screen.getByTestId("section").textContent).toBe("claude"));
  });

  it("turns a provider on", async () => {
    await open();
    const toggle = screen.getByRole("switch", { name: "Use Antigravity" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
    await waitFor(() => expect(saved("antigravity")?.enabled).toBe(true));
  });

  it("puts the switch back and says why when saving fails", async () => {
    await open();
    scenario("providers-failed");
    const toggle = screen.getByRole("switch", { name: "Use Claude" });
    fireEvent.click(toggle);
    expect(await screen.findByText(/Couldn't save the provider: .*read-only/)).toBeTruthy();
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
  });

  it("changes the default for new chats", async () => {
    await open();
    click("Provider");
    fireEvent.click(await screen.findByRole("option", { name: "Codex Work" }));
    await waitFor(() => expect(providerFixture.get().defaultSelection).toEqual({ providerId: "codex-work", model: null, effort: null }));
    click("Model");
    fireEvent.click(await screen.findByRole("option", { name: "GPT-6-Sol" }));
    await waitFor(() => expect(providerFixture.get().defaultSelection.model).toBe("gpt-6-sol"));
  });

  it("replaces a saved API key and keeps the other variables", async () => {
    const update = vi.spyOn(providerFixture, "update");
    await open(/^Codex Work/);
    expect(screen.getByText("A key is saved. Enter a new one to replace it.")).toBeTruthy();
    expect((screen.getByLabelText("Key") as HTMLInputElement).value).toBe("");
    type("Key", "sk-new");
    click("Save");
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith("codex-work", {
        env: [
          { name: "RUST_LOG", secret: false, value: "warn" },
          { name: "CODEX_API_KEY", secret: true, value: "sk-new" },
        ],
      }),
    );
    await waitFor(() => expect((screen.getByLabelText("Key") as HTMLInputElement).value).toBe(""));
  });

  it("adds a secret variable, then never shows its value", async () => {
    await open(/^Codex Work/);
    click("Add variable");
    type("Variable name", "TOKEN", within(screen.getByRole("group", { name: "Variable name" })));
    const row = within(screen.getByRole("group", { name: "TOKEN" }));
    fireEvent.click(row.getByRole("checkbox", { name: "Secret" }));
    save();
    expect((await screen.findByRole("alert")).textContent).toBe("Enter a value.");
    type("Value of TOKEN", "hush", row);
    save();
    await waitFor(() => expect(saved("codex-work")?.env).toContainEqual({ name: "TOKEN", secret: true, value: null }));
    expect(saved("codex-work")?.env.map(({ name }) => name)).toContain("CODEX_API_KEY");
    const value = await waitFor(() => {
      const input = screen.getByLabelText("Value of TOKEN") as HTMLInputElement;
      expect(input.value).toBe("");
      return input;
    });
    expect(value.placeholder).toBe("Saved");
  });

  it("keeps what was typed through an update from elsewhere and a visit to another provider", async () => {
    const list = await open(/^Codex Work/);
    type("Binary path", "/opt/codex");
    const settings = { ...providerFixture.get(), providers: providerFixture.get().providers.map((provider) => (provider.id === "codex-work" ? { ...provider, name: "Renamed" } : provider)) };
    act(() => (connectionController() as unknown as { dispatch(event: unknown): void }).dispatch({ type: "providers.updated", settings }));
    expect(await screen.findByRole("article", { name: "Renamed" })).toBeTruthy();
    fireEvent.click(within(list).getByRole("button", { name: /^OpenCode/ }));
    fireEvent.click(within(list).getByRole("button", { name: /^Renamed/ }));
    expect((screen.getByLabelText("Binary path") as HTMLInputElement).value).toBe("/opt/codex");
    save();
    await waitFor(() => expect(saved("codex-work")?.config).toEqual({ binaryPath: "/opt/codex", homePath: "/home/dev/.codex-work", launchArgs: [] }));
  });

  it("hides, favorites, moves and adds models", async () => {
    await open(/^Codex Work/);
    click("Show GPT-6-Sol in pickers");
    click("Favorite My model");
    click("Move My model up");
    await waitFor(() => {
      expect(saved("codex-work")?.models.map(({ id, hidden, favorite }) => [id, hidden, favorite])).toEqual([
        ["my-model", false, true],
        ["gpt-6-sol", true, false],
      ]);
    });
    type("Custom model", "gpt-6-sol");
    click("Add");
    expect((await screen.findByRole("alert")).textContent).toBe("This model is already in the list.");
    type("Custom model", "gpt-7");
    click("Add");
    expect(await screen.findByRole("button", { name: "Remove gpt-7" })).toBeTruthy();
    click("Remove My model");
    await waitFor(() => expect(saved("codex-work")?.models.map(({ id }) => id)).toEqual(["gpt-6-sol", "gpt-7"]));
  });

  it("adds a provider and opens it", async () => {
    await open();
    click("Add provider");
    const dialog = within(await screen.findByRole("dialog", { name: "Add provider" }));
    fireEvent.click(dialog.getByRole("button", { name: "Add provider" }));
    expect(await dialog.findByText("Enter a name.")).toBeTruthy();
    type("Name", "Codex Home", dialog);
    expect((dialog.getByLabelText("ID") as HTMLInputElement).value).toBe("codex-home");
    type("Home path", "~/.codex-home", dialog);
    fireEvent.click(dialog.getByRole("button", { name: "Add provider" }));
    expect(await screen.findByRole("article", { name: "Codex Home" })).toBeTruthy();
    expect(saved("codex-home")).toMatchObject({ agent: "codex", builtIn: false, enabled: true, config: { homePath: "~/.codex-home" } });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add provider" })).toBeNull());
  });

  it("deletes an added provider and resets a built-in one after confirming", async () => {
    const list = await open(/^Codex Work/);
    click("Delete…");
    fireEvent.click(await screen.findByRole("button", { name: "Delete provider" }));
    await waitFor(() => expect(saved("codex-work")).toBeUndefined());
    await waitFor(() => expect(within(list).queryByRole("button", { name: /^Codex Work/ })).toBeNull());
    const remove = vi.spyOn(providerFixture, "remove");
    fireEvent.click(within(list).getByRole("button", { name: /^OpenCode/ }));
    click("Reset…");
    fireEvent.click(await screen.findByRole("button", { name: "Reset provider" }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith("opencode"));
  });

  it("checks the providers again", async () => {
    const refresh = vi.spyOn(providerFixture, "refresh");
    await open();
    click("Check all providers again");
    await waitFor(() => expect(refresh).toHaveBeenCalledWith(undefined));
    expect(await screen.findByText("Checked just now")).toBeTruthy();
  });

  it("says when the controller is too old", async () => {
    scenario("outdated");
    renderRoutes([{ path: "*", element: <Page /> }], "/overview?preferences=providers");
    expect(await screen.findByText("Tesseract is too old for providers")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Add provider" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
