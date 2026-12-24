import { MotionGlobalConfig } from "motion/react";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { routePatterns, type AgentRun, type DeleteAgentRuns, type Provider, type ProviderSettings, type StartAgentRun } from "@tesseract/protocol";
import { sampleAgentRun, sampleProviderSettings, sampleUpload } from "@tesseract/protocol/fixtures";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ROUTES } from "../../app/routes";
import { usePaletteStore } from "../../app/palette/store";
import { COMPOSER_LABELS } from "../../components/Composer/labels";
import { AGENT_MODEL_PICKER_LABELS, ATTACHMENT_LABELS, CONVERSATION_LABELS, EFFORT_LABELS, MANAGE_LABELS, PROVIDER_LABELS } from "../../features/agents/labels";
import { resetAgentsUi, useAgentsUi } from "../../features/agents/store";
import { resetAgentsFixtures, SCENARIOS } from "../../fixtures/agents/http";
import { httpFixtures, overrideIpcFixtures } from "../../fixtures/registry";
import { reply } from "../../fixtures/types";
import type { HttpFixtureRoute } from "../../fixtures/types";
import { createMemoryRouter, RouterProvider } from "react-router";
import { renderRoutes, renderWithProviders } from "../../test/render";

MotionGlobalConfig.skipAnimations = true;

const SLOW = { timeout: 5000 };

function useScenario(name: string) {
  window.history.replaceState(null, "", `/?scenario=${name}`);
}

beforeEach(() => {
  resetAgentsUi();
  resetAgentsFixtures();
  useScenario(SCENARIOS.list);
});

const cleanups: (() => void)[] = [];

afterEach(() => {
  window.history.replaceState(null, "", "/");
  while (cleanups.length) cleanups.pop()!();
});

function withRoutes(...routes: HttpFixtureRoute[]) {
  httpFixtures.unshift(...routes);
  cleanups.push(() => httpFixtures.splice(0, routes.length));
}

function composerOf(input: HTMLElement): HTMLElement {
  let node: HTMLElement | null = input;
  while (node && !within(node).queryByRole("button", { name: COMPOSER_LABELS.attach })) node = node.parentElement;
  return node!;
}

function captureStarts(): StartAgentRun[] {
  const bodies: StartAgentRun[] = [];
  withRoutes({
    method: "POST",
    path: routePatterns.rest.agentRuns,
    respond: ({ body }) => {
      const request = body as StartAgentRun;
      bodies.push(request);
      return { ...sampleAgentRun, id: `run_test_${bodies.length}`, prompt: request.prompt, projectId: request.projectId ?? null, archivedAt: null } satisfies AgentRun;
    },
  });
  return bodies;
}

/** `null`: a controller without providers. */
function withProviders(settings: ProviderSettings | null) {
  withRoutes({ method: "GET", path: routePatterns.rest.providers, respond: () => settings ?? reply(404, { error: { code: "not_found", message: "Not found" } }) });
}

const changed = (id: string, change: Partial<Provider>) => sampleProviderSettings.providers.map((provider) => (provider.id === id ? { ...provider, ...change } : provider));
const CODEX_DEFAULT: ProviderSettings = { ...sampleProviderSettings, defaultSelection: { providerId: "codex-work", model: "gpt-6-sol", effort: "high" } };

async function openComposer() {
  const input = await screen.findByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" }, SLOW);
  const composer = composerOf(input);
  const trigger = () => within(composer).getByRole("button", { name: AGENT_MODEL_PICKER_LABELS.picker });
  return {
    input,
    composer,
    trigger,
    openPicker: async () => {
      fireEvent.click(trigger());
      return screen.findByRole("dialog", { name: AGENT_MODEL_PICKER_LABELS.picker });
    },
    send: (prompt: string) => {
      fireEvent.change(input, { target: { value: prompt } });
      fireEvent.click(within(composer).getByRole("button", { name: "Start conversation" }));
    },
  };
}

describe("AgentsPage", () => {
  it("shows the empty detail without a conversation list", async () => {
    renderRoutes(ROUTES, "/agents");
    expect(await screen.findByText("No conversation selected", {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole("listbox", { name: "Conversations" })).toBeNull();
  });

  it("opens the new conversation view and fills a suggestion without sending", async () => {
    renderRoutes(ROUTES, "/agents");
    fireEvent.click(await screen.findByRole("button", { name: "New conversation" }, SLOW));
    const input = await screen.findByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" });
    fireEvent.click(screen.getByRole("button", { name: "Fix failing tests" }));
    expect((input as HTMLTextAreaElement).value).toBe("Run the test suite, find the failing tests and fix them.");
    expect(useAgentsUi.getState().view).toBe("new");
  });

  it("starts a conversation and selects the new run", async () => {
    renderRoutes(ROUTES, "/agents/new");
    const input = await screen.findByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" }, SLOW);
    fireEvent.change(input, { target: { value: "Write the release notes" } });
    fireEvent.click(screen.getByRole("button", { name: "Start conversation" }));
    await waitFor(() => expect(useAgentsUi.getState().view).toBe("conversation"));
    expect(useAgentsUi.getState().selectedRunId).toMatch(/^run_/);
    expect(useAgentsUi.getState().draft.prompt).toBe("");
    await waitFor(() => {
      const reply = document.querySelector("section textarea");
      expect(reply).toBeTruthy();
      expect(document.activeElement).toBe(reply);
    }, SLOW);
  });

  it("replaces a stopped chat with its edited rerun in the chat lists", async () => {
    const stopped: AgentRun = { ...sampleAgentRun, id: "run_stopped", sessionId: "s_stopped", prompt: "Old prompt", state: "cancelled", archivedAt: null };
    const rerun: AgentRun = { ...sampleAgentRun, id: "run_rerun", sessionId: "s_rerun", prompt: "New prompt", state: "running", endedAt: null, archivedAt: null };
    const starts: StartAgentRun[] = [];
    const archives: unknown[] = [];
    withRoutes(
      {
        method: "GET",
        path: routePatterns.rest.agentRuns,
        respond: ({ query }) => {
          const archived = archives.length > 0;
          if (query.get("archived")) return archived ? [{ ...stopped, archivedAt: stopped.startedAt }] : [];
          return [...(starts.length > 0 ? [rerun] : []), ...(archived ? [] : [stopped])];
        },
      },
      { method: "GET", path: routePatterns.rest.agentRun, respond: ({ params }) => ({ ...(params[0] === rerun.id ? rerun : stopped), events: [] }) },
      {
        method: "POST",
        path: routePatterns.rest.agentRuns,
        respond: ({ body }) => {
          starts.push(body as StartAgentRun);
          return rerun;
        },
      },
      {
        method: "POST",
        path: routePatterns.rest.agentRunsArchive,
        respond: ({ body }) => {
          archives.push(body);
          return { count: 1 };
        },
      },
    );
    renderRoutes(ROUTES, "/agents");
    act(() => useAgentsUi.getState().select(stopped.id));
    fireEvent.click(await screen.findByRole("button", { name: CONVERSATION_LABELS.editRerun }, SLOW));
    const input = screen.getByDisplayValue("Old prompt");
    fireEvent.change(input, { target: { value: "New prompt" } });
    expect(archives).toHaveLength(0);
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(archives).toEqual([{ ids: [stopped.id], archived: true }]));
    expect(starts[0]).toMatchObject({ prompt: "New prompt" });
    expect(starts[0]!.resumeSessionId).toBeUndefined();
    expect(useAgentsUi.getState().selectedRunId).toBe(rerun.id);
  });

  it("on an old controller, starts a new chat with opencode and one of its models", async () => {
    const starts = captureStarts();
    withProviders(null);
    withRoutes({ method: "GET", path: routePatterns.rest.opencodeModels, respond: () => ({ available: true, models: ["opencode/big-pickle", "anthropic/claude-sonnet-4-5"], efforts: { "anthropic/claude-sonnet-4-5": ["low", "high"] } }) });
    renderRoutes(ROUTES, "/agents/new");
    const input = await screen.findByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" }, SLOW);
    const composer = composerOf(input);
    fireEvent.click(within(composer).getByRole("button", { name: AGENT_MODEL_PICKER_LABELS.picker }));
    fireEvent.click(await screen.findByRole("button", { name: "OpenCode" }));
    fireEvent.click(await screen.findByRole("option", { name: "opencode/big-pickle" }, SLOW));
    expect(useAgentsUi.getState().draft.choice).toMatchObject({ agent: "opencode", model: "opencode/big-pickle" });
    fireEvent.change(input, { target: { value: "Fix the build" } });
    fireEvent.click(within(composer).getByRole("button", { name: "Start conversation" }));
    await waitFor(() => expect(starts).toHaveLength(1));
    expect(starts[0]).toMatchObject({ prompt: "Fix the build", agent: "opencode", model: "opencode/big-pickle" });
  });

  it("on an old controller, offers the effort levels of the picked opencode model and drops the level with the model", async () => {
    const starts = captureStarts();
    withProviders(null);
    withRoutes({
      method: "GET",
      path: routePatterns.rest.opencodeModels,
      respond: () => ({ available: true, models: ["opencode/big-pickle", "anthropic/claude-sonnet-4-5"], efforts: { "anthropic/claude-sonnet-4-5": ["low", "high"] } }),
    });
    renderRoutes(ROUTES, "/agents/new");
    const input = await screen.findByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" }, SLOW);
    const composer = composerOf(input);
    const pickModel = async (name: string) => {
      fireEvent.click(within(composer).getByRole("button", { name: AGENT_MODEL_PICKER_LABELS.picker }));
      fireEvent.click(await screen.findByRole("button", { name: "OpenCode" }));
      fireEvent.click(await screen.findByRole("option", { name }, SLOW));
    };
    const pickHigh = async () => {
      fireEvent.click(await within(composer).findByRole("button", { name: EFFORT_LABELS.effort }));
      fireEvent.click(await screen.findByRole("option", { name: "High" }));
    };
    await pickModel("anthropic/claude-sonnet-4-5");
    await pickHigh();
    expect(useAgentsUi.getState().draft.choice?.effort).toBe("high");
    await pickModel("opencode/big-pickle");
    expect(useAgentsUi.getState().draft.choice?.effort).toBe("");
    expect(within(composer).queryByRole("button", { name: EFFORT_LABELS.effort })).toBeNull();
    await pickModel("anthropic/claude-sonnet-4-5");
    await pickHigh();
    fireEvent.change(input, { target: { value: "Fix the build" } });
    fireEvent.click(within(composer).getByRole("button", { name: "Start conversation" }));
    await waitFor(() => expect(starts).toHaveLength(1));
    expect(starts[0]).toMatchObject({ agent: "opencode", model: "anthropic/claude-sonnet-4-5", effort: "high" });
  });

  it("starts a conversation with only an image attachment", async () => {
    const starts = captureStarts();
    withRoutes({ method: "POST", path: routePatterns.rest.uploads, respond: () => sampleUpload });
    cleanups.push(
      overrideIpcFixtures({
        attachments: {
          clipboardHasImage: () => true,
          pasteImage: () => ({ name: "shot.png", mimeType: "image/png", size: 4, base64: "AAAA" }),
        },
      }),
    );
    renderRoutes(ROUTES, "/agents/new");
    const composer = composerOf(await screen.findByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" }, SLOW));
    fireEvent.click(within(composer).getByRole("button", { name: COMPOSER_LABELS.attach }));
    fireEvent.click(await screen.findByRole("menuitem", { name: COMPOSER_LABELS.paste }));
    expect(await within(composer).findByLabelText("shot.png")).toBeTruthy();
    const send = within(composer).getByRole("button", { name: "Start conversation" });
    await waitFor(() => expect((send as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(send);
    await waitFor(() => expect(starts).toHaveLength(1));
    expect(starts[0]).toMatchObject({ prompt: ATTACHMENT_LABELS.promptImage, attachmentIds: [sampleUpload.id] });
    await waitFor(() => expect(useAgentsUi.getState().view).toBe("conversation"));
  });

  it("sends one-shot params once and clears the draft afterwards", async () => {
    const starts = captureStarts();
    const router = createMemoryRouter(ROUTES, {
      initialEntries: [{ pathname: "/agents", state: { params: { prompt: "Ship it", send: true, projectId: "tesseract" }, at: 1 } }],
    });
    renderWithProviders(<RouterProvider router={router} />);
    await waitFor(() => expect(starts).toHaveLength(1), SLOW);
    expect(starts[0]).toMatchObject({ prompt: "Ship it", projectId: "tesseract", agent: "claude", providerId: "claude" });
    await waitFor(() => expect(useAgentsUi.getState().view).toBe("conversation"));
    expect(useAgentsUi.getState().draft).toEqual({ prompt: "", projectId: "", choice: null });
    await waitFor(() => expect(router.state.location.state).toBeNull());
    await router.navigate("/agents/new");
    await screen.findByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" });
    expect(starts).toHaveLength(1);
  });

  it("deletes all finished conversations by explicit ids", async () => {
    const deletes: DeleteAgentRuns[] = [];
    withRoutes({
      method: "POST",
      path: routePatterns.rest.agentRunsDelete,
      respond: ({ body }) => {
        deletes.push(body as DeleteAgentRuns);
        return { count: "ids" in (body as object) ? (body as { ids: string[] }).ids.length : 0 };
      },
    });
    renderRoutes(ROUTES, "/agents");
    const more = await screen.findByRole("button", { name: MANAGE_LABELS.more }, SLOW);
    await waitFor(() => expect((more as HTMLButtonElement).disabled).toBe(false), SLOW);
    fireEvent.click(more);
    fireEvent.click(await screen.findByRole("menuitem", { name: MANAGE_LABELS.deleteAll }));
    const pending = useAgentsUi.getState().pendingDelete;
    expect(pending?.body).toEqual({ ids: pending?.ids });
    expect(pending?.ids.length).toBeGreaterThan(0);
  });

  it("opens the floating conversation search", async () => {
    renderRoutes(ROUTES, "/agents?search");
    const dialog = await screen.findByRole("dialog", { name: "Search conversations" }, SLOW);
    await within(dialog).findByText("yes write this down to artiftecutre", {}, SLOW);
    const input = within(dialog).getByRole("combobox");
    fireEvent.change(input, { target: { value: "hybrid" } });
    await waitFor(() => expect(within(dialog).queryByText("yes write this down to artiftecutre")).toBeNull());
    fireEvent.change(input, { target: { value: "zzz-nothing" } });
    expect(await within(dialog).findByText("No results for “zzz-nothing”")).toBeTruthy();
    usePaletteStore.getState().close();
  });

  describe("providers", () => {
    it("starts with the default selection and names it", async () => {
      const starts = captureStarts();
      withProviders(CODEX_DEFAULT);
      renderRoutes(ROUTES, "/agents/new");
      const { trigger, send } = await openComposer();
      await waitFor(() => expect(trigger().textContent).toBe("Codex Work · GPT-6-Sol"));
      send("Fix it");
      await waitFor(() => expect(starts).toHaveLength(1));
      expect(starts[0]).toMatchObject({ agent: "codex", providerId: "codex-work", model: "gpt-6-sol", effort: "high" });
    });

    it("sends the sidebar's prompt with the default provider", async () => {
      const starts = captureStarts();
      withProviders(CODEX_DEFAULT);
      const router = createMemoryRouter(ROUTES, { initialEntries: [{ pathname: "/agents", state: { params: { prompt: "Ship it", send: true }, at: 1 } }] });
      renderWithProviders(<RouterProvider router={router} />);
      await waitFor(() => expect(starts).toHaveLength(1), SLOW);
      expect(starts[0]).toMatchObject({ prompt: "Ship it", agent: "codex", providerId: "codex-work", model: "gpt-6-sol", effort: "high" });
    });

    it("switches provider, drops an effort it lacks and keeps the pick for the next chat", async () => {
      const starts = captureStarts();
      withProviders(CODEX_DEFAULT);
      renderRoutes(ROUTES, "/agents/new");
      const { trigger, openPicker, send } = await openComposer();
      await waitFor(() => expect(trigger().textContent).toContain("Codex Work"));
      const dialog = await openPicker();
      fireEvent.click(within(dialog).getByRole("button", { name: "OpenCode" }));
      fireEvent.click(within(dialog).getByRole("option", { name: "opencode/big-pickle" }));
      const choice = { providerId: "opencode", agent: "opencode", model: "opencode/big-pickle", effort: "" };
      expect(useAgentsUi.getState().draft.choice).toEqual(choice);
      send("Fix it");
      await waitFor(() => expect(starts).toHaveLength(1));
      expect(starts[0]).toMatchObject({ agent: "opencode", providerId: "opencode", model: "opencode/big-pickle" });
      expect(starts[0]!.effort).toBeUndefined();
      await waitFor(() => expect(useAgentsUi.getState().view).toBe("conversation"));
      expect(useAgentsUi.getState().draft.choice).toEqual(choice);
    });

    it("searches the models of every provider and lists favorites", async () => {
      withProviders(sampleProviderSettings);
      renderRoutes(ROUTES, "/agents/new");
      const { openPicker } = await openComposer();
      const dialog = await openPicker();
      fireEvent.click(await within(dialog).findByRole("button", { name: AGENT_MODEL_PICKER_LABELS.favorites }));
      expect(within(dialog).getAllByRole("option").map((option) => option.textContent)).toEqual(["anthropic/claude-sonnet-5-6"]);
      fireEvent.change(within(dialog).getByRole("searchbox"), { target: { value: "gpt" } });
      const group = within(dialog).getByRole("group", { name: "Codex Work" });
      fireEvent.click(within(group).getByRole("option", { name: "GPT-6-Sol" }));
      expect(useAgentsUi.getState().draft.choice).toMatchObject({ providerId: "codex-work", model: "gpt-6-sol" });
    });

    it("says why a provider is not ready and links to its settings", async () => {
      withProviders(sampleProviderSettings);
      renderRoutes(ROUTES, "/agents/new");
      const { openPicker } = await openComposer();
      const dialog = await openPicker();
      fireEvent.click(await within(dialog).findByRole("button", { name: "Codex" }));
      expect(within(dialog).getByText("Run codex login to sign in.")).toBeTruthy();
      expect(within(dialog).queryByRole("option")).toBeNull();
      expect(within(dialog).queryByRole("button", { name: "Antigravity" })).toBeNull();
      expect(within(dialog).getAllByRole("button", { name: AGENT_MODEL_PICKER_LABELS.manage })).toHaveLength(2);
    });

    it("goes back to the default when the picked provider is turned off", async () => {
      const starts = captureStarts();
      withProviders({ ...sampleProviderSettings, providers: changed("codex-work", { enabled: false, state: "disabled" }) });
      useAgentsUi.getState().setDraft({ choice: { providerId: "codex-work", agent: "codex", model: "gpt-6-sol", effort: "" } });
      renderRoutes(ROUTES, "/agents/new");
      const { trigger, send } = await openComposer();
      await waitFor(() => expect(trigger().textContent).toBe("Claude · Default model"));
      send("Fix it");
      await waitFor(() => expect(starts).toHaveLength(1));
      expect(starts[0]).toMatchObject({ agent: "claude", providerId: "claude" });
      expect(starts[0]!.model).toBeUndefined();
    });

    it("locks the composer while every provider is off", async () => {
      withProviders({ ...sampleProviderSettings, providers: sampleProviderSettings.providers.map((provider) => ({ ...provider, enabled: false })) });
      renderRoutes(ROUTES, "/agents/new");
      const { trigger, input } = await openComposer();
      expect(await screen.findByText(PROVIDER_LABELS.allOff)).toBeTruthy();
      expect(trigger().textContent).toBe(AGENT_MODEL_PICKER_LABELS.none);
      expect((input as HTMLTextAreaElement).readOnly).toBe(true);
    });
  });
});
