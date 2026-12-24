import { Alert } from "react-native";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { ApiError, TesseractClient } from "@tesseract/client";
import type { Provider, ProviderSettings, UpdateProvider } from "@tesseract/protocol";
import { sampleProviderSettings } from "@tesseract/protocol/fixtures";

import ProviderScreen from "@/app/settings/providers/[id]";
import ProvidersScreen from "@/app/settings/providers";
import AddProviderScreen from "@/app/settings/add-provider";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
let mockId = "codex-work";
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ id: mockId }),
  get router() {
    return mockRouter;
  },
}));

const MockClient = TesseractClient as unknown as jest.Mock;
let settings: ProviderSettings;
const fake = {
  providers: jest.fn(),
  updateProvider: jest.fn(),
  createProvider: jest.fn(),
  deleteProvider: jest.fn(),
  refreshProviders: jest.fn(),
  setDefaultProvider: jest.fn(),
};

const patch = (id: string, change: Partial<Provider>) => {
  settings = { ...settings, providers: settings.providers.map((provider) => (provider.id === id ? { ...provider, ...change } : provider)) };
  return settings;
};
const show = (node: React.ReactElement) => render(node, { wrapper: createWrapper(createTestQueryClient()) });

beforeEach(() => {
  resetSandboxState();
  seedActiveSandbox();
  jest.clearAllMocks();
  settings = structuredClone(sampleProviderSettings);
  mockId = "codex-work";
  fake.providers.mockReset().mockImplementation(async () => settings);
  fake.updateProvider.mockReset().mockImplementation(async (id: string, body: UpdateProvider) => patch(id, body.enabled === undefined ? {} : { enabled: body.enabled }));
  fake.createProvider.mockReset().mockImplementation(async () => settings);
  fake.deleteProvider.mockReset().mockImplementation(async (id: string) => (settings = { ...settings, providers: settings.providers.filter((provider) => provider.id !== id) }));
  fake.refreshProviders.mockReset().mockImplementation(async () => settings);
  fake.setDefaultProvider.mockReset().mockImplementation(async (defaultSelection) => (settings = { ...settings, defaultSelection }));
  MockClient.mockReset().mockImplementation(() => fake);
});

describe("Providers screen", () => {
  it("lists providers with their status, opens one and turns one on", async () => {
    await show(<ProvidersScreen />);
    expect(await screen.findByText("Signed in · Claude Max")).toBeOnTheScreen();
    expect(screen.getByText("Not installed")).toBeOnTheScreen();
    await fireEvent(screen.getByTestId("provider-antigravity-switch"), "valueChange", true);
    await waitFor(() => expect(fake.updateProvider).toHaveBeenCalledWith("antigravity", { enabled: true }));
    await waitFor(() => expect(screen.getByTestId("provider-antigravity-switch").props.value).toBe(true));
    await fireEvent.press(screen.getByTestId("provider-codex-work"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/settings/providers/[id]", params: { id: "codex-work" } });
    await fireEvent.press(screen.getByLabelText("Check again"));
    await waitFor(() => expect(fake.refreshProviders).toHaveBeenCalled());
  });

  it("changes the default for new chats", async () => {
    await show(<ProvidersScreen />);
    await fireEvent.press(await screen.findByTestId("default-provider"));
    await fireEvent.press(within(await screen.findByTestId("default-menu")).getByText("OpenCode"));
    await waitFor(() => expect(fake.setDefaultProvider).toHaveBeenCalledWith({ providerId: "opencode", model: null, effort: null }));
  });

  it("says when the computer is too old", async () => {
    fake.providers.mockRejectedValue(new ApiError(404, "not_found", "Not found"));
    await show(<ProvidersScreen />);
    expect(await screen.findByText("This computer can't manage providers yet")).toBeOnTheScreen();
  });

  it("offers a retry when loading fails", async () => {
    fake.providers.mockRejectedValueOnce(new ApiError(503, "unavailable", "Computer unreachable"));
    await show(<ProvidersScreen />);
    await fireEvent.press(await screen.findByLabelText("Try again"));
    expect(await screen.findByText("Signed in · Claude Max")).toBeOnTheScreen();
  });
});

describe("Provider screen", () => {
  it("replaces the API key, keeps the other variables and never shows a saved secret", async () => {
    await show(<ProviderScreen />);
    const input = await screen.findByTestId("provider-key-input");
    expect(input.props.value).toBe("");
    await fireEvent.changeText(input, "sk-new");
    await fireEvent.press(screen.getByTestId("provider-key-save"));
    await waitFor(() =>
      expect(fake.updateProvider).toHaveBeenCalledWith("codex-work", {
        env: [
          { name: "CODEX_API_KEY", secret: true, value: "sk-new" },
          { name: "RUST_LOG", secret: false, value: "warn" },
        ],
      }),
    );
    await waitFor(() => expect(screen.getByTestId("provider-key-input").props.value).toBe(""));
  });

  it("saves runtime fields, a variable and model choices", async () => {
    await show(<ProviderScreen />);
    await fireEvent.changeText(await screen.findByTestId("provider-launchArgs"), "-c\na=b");
    await fireEvent.press(screen.getByTestId("provider-runtime-save"));
    await waitFor(() => expect(fake.updateProvider).toHaveBeenLastCalledWith("codex-work", { config: { launchArgs: ["-c", "a=b"] } }));

    await waitFor(() => expect(screen.getByLabelText("Hide GPT-6-Sol")).toBeEnabled());
    await fireEvent.press(screen.getByLabelText("Hide GPT-6-Sol"));
    await waitFor(() => expect(fake.updateProvider).toHaveBeenLastCalledWith("codex-work", { hiddenModels: ["gpt-6-sol"] }));

    await fireEvent.press(screen.getByLabelText("Add"));
    await fireEvent.changeText(await screen.findByTestId("provider-env-name"), "TOKEN");
    await fireEvent.press(screen.getByTestId("provider-env-save"));
    expect(await screen.findByText("Enter a value.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId("provider-env-value"), "hush");
    await fireEvent.press(screen.getByTestId("provider-env-save"));
    await waitFor(() =>
      expect(fake.updateProvider).toHaveBeenLastCalledWith("codex-work", {
        env: [{ name: "CODEX_API_KEY", secret: true }, { name: "RUST_LOG", secret: false, value: "warn" }, { name: "TOKEN", secret: true, value: "hush" }],
      }),
    );
  });

  it("shows how to sign in, and links Claude to its accounts", async () => {
    mockId = "codex";
    const view = await show(<ProviderScreen />);
    expect(await screen.findByText("codex login")).toBeOnTheScreen();
    expect(screen.queryByTestId("provider-name")).toBeNull();
    await view.unmount();
    mockId = "claude";
    await show(<ProviderScreen />);
    await fireEvent.press(await screen.findByTestId("provider-claude-accounts"));
    expect(mockRouter.push).toHaveBeenCalledWith("/sandbox/claude");
  });

  it("deletes an added provider only after confirming", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => buttons?.[0]?.onPress?.());
    await show(<ProviderScreen />);
    await fireEvent.press(await screen.findByTestId("provider-remove"));
    expect(fake.deleteProvider).not.toHaveBeenCalled();
    alert.mockImplementation((_title, _message, buttons) => buttons?.[1]?.onPress?.());
    await fireEvent.press(screen.getByTestId("provider-remove"));
    await waitFor(() => expect(fake.deleteProvider).toHaveBeenCalledWith("codex-work"));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  });
});

describe("Add provider screen", () => {
  it("names the id, refuses a taken name and opens what it made", async () => {
    await show(<AddProviderScreen />);
    const name = await screen.findByTestId("add-provider-name");
    await fireEvent.changeText(name, "codex work");
    expect(await screen.findByText("Another provider has this name.")).toBeOnTheScreen();
    await fireEvent.changeText(name, "Codex Home");
    expect(screen.getByText("Its id will be codex-home. It can't be changed later.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("add-provider-create"));
    await waitFor(() => expect(fake.createProvider).toHaveBeenCalledWith({ agent: "codex", name: "Codex Home", id: "codex-home" }));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: "/settings/providers/[id]", params: { id: "codex-home" } }));
  });
});
