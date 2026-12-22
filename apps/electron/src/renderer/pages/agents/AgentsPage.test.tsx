import { MotionGlobalConfig } from "motion/react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { routePatterns, type AgentRun, type DeleteAgentRuns, type StartAgentRun } from "@tesseract/protocol";
import { sampleAgentRun, sampleUpload } from "@tesseract/protocol/fixtures";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ROUTES } from "../../app/routes";
import { usePaletteStore } from "../../app/palette/store";
import { COMPOSER_LABELS } from "../../components/Composer/labels";
import { AGENT_LABELS, AGENT_MODEL_PICKER_LABELS, ATTACHMENT_LABELS, MANAGE_LABELS } from "../../features/agents/labels";
import { resetAgentsUi, useAgentsUi } from "../../features/agents/store";
import { resetAgentsFixtures, SCENARIOS } from "../../fixtures/agents/http";
import { httpFixtures, overrideIpcFixtures } from "../../fixtures/registry";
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

  it("starts a new chat with opencode and one of its models; the Claude account picker goes away", async () => {
    const starts = captureStarts();
    withRoutes({ method: "GET", path: routePatterns.rest.opencodeModels, respond: () => ({ available: true, models: ["opencode/big-pickle", "anthropic/claude-sonnet-4-5"] }) });
    renderRoutes(ROUTES, "/agents/new");
    const input = await screen.findByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" }, SLOW);
    const composer = composerOf(input);
    fireEvent.click(within(composer).getByRole("button", { name: AGENT_MODEL_PICKER_LABELS.picker }));
    fireEvent.click(await screen.findByRole("button", { name: AGENT_LABELS.opencode }));
    fireEvent.click(await screen.findByRole("option", { name: "opencode/big-pickle" }, SLOW));
    expect(useAgentsUi.getState().draft).toMatchObject({ agent: "opencode", model: "opencode/big-pickle" });
    fireEvent.change(input, { target: { value: "Fix the build" } });
    fireEvent.click(within(composer).getByRole("button", { name: "Start conversation" }));
    await waitFor(() => expect(starts).toHaveLength(1));
    expect(starts[0]).toMatchObject({ prompt: "Fix the build", agent: "opencode", model: "opencode/big-pickle" });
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
    expect(starts[0]).toMatchObject({ prompt: "Ship it", projectId: "tesseract" });
    await waitFor(() => expect(useAgentsUi.getState().view).toBe("conversation"));
    expect(useAgentsUi.getState().draft).toEqual({ prompt: "", projectId: "", agent: "claude", model: "" });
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
});
