import { routePatterns, type StartAgentRun } from "@tesseract/protocol";
import { sampleAgentRun, sampleProviderSettings } from "@tesseract/protocol/fixtures";
import { act, screen, waitFor } from "@testing-library/react";
import { useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetAgentsUi } from "../../features/agents/store";
import { httpFixtures } from "../../fixtures/registry";
import { renderRoutes } from "../../test/render";
import { useSidebarComposer } from "./use-sidebar-composer";

const starts: StartAgentRun[] = [];
let composer: ReturnType<typeof useSidebarComposer>;

function Probe() {
  composer = useSidebarComposer();
  return (
    <p>
      {composer.agent} {JSON.stringify((useLocation().state as { params?: unknown } | null)?.params ?? null)}
    </p>
  );
}

beforeEach(() => {
  resetAgentsUi();
  starts.length = 0;
  httpFixtures.unshift(
    { method: "GET", path: routePatterns.rest.providers, respond: () => ({ ...sampleProviderSettings, defaultSelection: { providerId: "codex-work", model: null, effort: "low" } }) },
    {
      method: "POST",
      path: routePatterns.rest.agentRuns,
      respond: ({ body }) => {
        starts.push(body as StartAgentRun);
        return { ...sampleAgentRun, id: "run_sidebar" };
      },
    },
  );
});

afterEach(() => {
  httpFixtures.splice(0, 2);
});

describe("useSidebarComposer", () => {
  it("starts /new with the default provider", async () => {
    renderRoutes([{ path: "*", element: <Probe /> }], "/overview");
    await screen.findByText(/^codex/);
    act(() => composer.send({ prompt: "/new Fix it", projectId: null }));
    await waitFor(() => expect(starts).toHaveLength(1));
    expect(starts[0]).toMatchObject({ prompt: "Fix it", agent: "codex", providerId: "codex-work", effort: "low" });
  });

  it("hands a plain prompt with the chosen provider to the Agents page", async () => {
    renderRoutes([{ path: "*", element: <Probe /> }], "/overview");
    await screen.findByText(/^codex/);
    act(() => composer.send({ prompt: "Fix it", projectId: null }));
    const shown = await screen.findByText(/"send":true/);
    expect(shown.textContent).toContain('"agent":"codex"');
    expect(shown.textContent).toContain('"providerId":"codex-work"');
    expect(shown.textContent).toContain('"effort":"low"');
    expect(starts).toHaveLength(0);
  });

  it("starts a chat in a new window with the chosen provider", async () => {
    renderRoutes([{ path: "*", element: <Probe /> }], "/overview");
    await screen.findByText(/^codex/);
    act(() => composer.sendToWindow({ prompt: "Fix it", projectId: "tesseract" }));
    await waitFor(() => expect(starts).toHaveLength(1));
    expect(starts[0]).toMatchObject({ prompt: "Fix it", projectId: "tesseract", agent: "codex", providerId: "codex-work", effort: "low" });
  });
});
