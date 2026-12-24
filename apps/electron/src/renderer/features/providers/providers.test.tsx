import type { ProviderSettings, ServerEvent } from "@tesseract/protocol";
import { sampleProviderSettings } from "@tesseract/protocol/fixtures";
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectionController, resetConnectionRuntime } from "../../app/connection";
import { providerFixture } from "../../fixtures/providers/data";
import { renderWithProviders } from "../../test/render";
import { applyProviderUpdate, providerStatus, useProviders } from ".";

const find = (id: string) => sampleProviderSettings.providers.find((provider) => provider.id === id)!;

describe("applyProviderUpdate", () => {
  it("changes only the named fields and never keeps a secret", () => {
    const work = find("codex-work");
    const next = applyProviderUpdate(work, { config: { binaryPath: "/opt/codex" }, env: [{ name: "TOKEN", secret: true, value: "hush" }] });
    expect(next.config).toEqual({ ...work.config, binaryPath: "/opt/codex" });
    expect(next.env).toEqual([{ name: "TOKEN", secret: true, value: null }]);
    expect(next.models).toEqual(work.models);
  });

  it("adds and removes custom models, and orders the named ones first", () => {
    const next = applyProviderUpdate(find("codex-work"), { customModels: [{ id: "other" }], modelOrder: ["other"], hiddenModels: ["gpt-6-sol"], favoriteModels: ["other"] });
    expect(next.models.map(({ id, custom, hidden, favorite }) => [id, custom, hidden, favorite])).toEqual([
      ["other", true, false, true],
      ["gpt-6-sol", false, true, false],
    ]);
  });

  it("checks a provider that was turned on", () => {
    expect(applyProviderUpdate(find("antigravity"), { enabled: true }).state).toBe("checking");
    expect(applyProviderUpdate(find("claude"), { enabled: false }).state).toBe("disabled");
  });
});

describe("providerStatus", () => {
  it("names each state", () => {
    expect(["claude", "codex", "antigravity", "cursor"].map((id) => providerStatus(find(id)).headline)).toEqual(["Ready · Claude Max", "Signed out", "Off", "Not installed"]);
    expect(providerStatus({ ...find("claude"), state: "error" })).toEqual({ headline: "Needs attention", tone: "danger" });
    expect(providerStatus({ ...find("claude"), state: "checking" }).headline).toBe("Checking…");
  });
});

function Names({ id }: { id: string }) {
  const { settings, unsupported } = useProviders();
  return <p data-testid={id}>{unsupported ? "unsupported" : settings?.providers.map((provider) => provider.name).join(",")}</p>;
}

const dispatch = (event: Partial<ServerEvent>) => act(() => (connectionController() as unknown as { dispatch(event: unknown): void }).dispatch(event));

describe("useProviders", () => {
  beforeEach(() => {
    providerFixture.reset();
    resetConnectionRuntime();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetConnectionRuntime();
    window.history.replaceState(null, "", "/");
  });

  const renamed = (name: string): ProviderSettings => ({ ...sampleProviderSettings, providers: [{ ...find("claude"), name }] });

  it("shares one entry, takes updates from events and reads again on hello", async () => {
    renderWithProviders(
      <>
        <Names id="a" />
        <Names id="b" />
      </>,
    );
    await waitFor(() => expect(screen.getByTestId("a").textContent).toContain("Codex Work"));
    await waitFor(() => expect(connectionController().state.status).toBe("online"));
    dispatch({ type: "providers.updated", settings: renamed("From an event") });
    await waitFor(() => expect(screen.getByTestId("b").textContent).toBe("From an event"));
    const get = vi.spyOn(providerFixture, "get").mockReturnValue(renamed("After reconnecting"));
    dispatch({ type: "hello", protocolVersion: 1, sandboxId: "x" });
    await waitFor(() => expect(screen.getByTestId("a").textContent).toBe("After reconnecting"));
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("says when the controller has no providers", async () => {
    window.history.replaceState(null, "", "/?scenario=outdated");
    renderWithProviders(<Names id="a" />);
    await waitFor(() => expect(screen.getByTestId("a").textContent).toBe("unsupported"));
  });
});
