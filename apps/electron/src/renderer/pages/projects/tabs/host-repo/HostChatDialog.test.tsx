import { routePatterns, type StartAgentRun } from "@tesseract/protocol";
import { sampleAgentRun, sampleProviderSettings } from "@tesseract/protocol/fixtures";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApiClient } from "../../../../app/data";
import { AGENT_MODEL_PICKER_LABELS } from "../../../../features/agents/labels";
import { httpFixtures } from "../../../../fixtures/registry";
import type { HttpFixtureRoute } from "../../../../fixtures/types";
import { renderRoutes } from "../../../../test/render";
import { HostChatDialog } from "./HostChatDialog";
import { HOST_REPO_LABELS as L } from "./labels";

MotionGlobalConfig.skipAnimations = true;

let added = 0;

function serve(...routes: HttpFixtureRoute[]) {
  httpFixtures.unshift(...routes);
  added += routes.length;
}

afterEach(() => {
  httpFixtures.splice(0, added);
  added = 0;
});

describe("HostChatDialog", () => {
  it("starts a chat on this computer with the picked provider", async () => {
    const starts: StartAgentRun[] = [];
    serve(
      { method: "GET", path: routePatterns.rest.providers, respond: () => sampleProviderSettings },
      {
        method: "POST",
        path: routePatterns.rest.agentRuns,
        respond: ({ body }) => {
          starts.push(body as StartAgentRun);
          return { ...sampleAgentRun, agent: "opencode", providerId: "opencode" };
        },
      },
    );
    const client = createApiClient({ apiUrl: "http://127.0.0.1:7702", token: "fixture-host-workspace" });
    renderRoutes([{ path: "*", element: <HostChatDialog open client={client} projectId="tesseract" folder="app" onClose={vi.fn()} /> }], "/projects/tesseract");
    const trigger = await screen.findByRole("button", { name: AGENT_MODEL_PICKER_LABELS.picker });
    await waitFor(() => expect(trigger.textContent).toBe("Claude · Default model"));
    fireEvent.click(trigger);
    const picker = await screen.findByRole("dialog", { name: AGENT_MODEL_PICKER_LABELS.picker });
    fireEvent.click(await within(picker).findByRole("button", { name: "OpenCode" }));
    fireEvent.click(await within(picker).findByRole("option", { name: "opencode/big-pickle" }));
    fireEvent.change(screen.getByRole("textbox", { name: L.chatPlaceholder }), { target: { value: "Fix it" } });
    fireEvent.click(screen.getByRole("button", { name: L.chatSend }));
    await waitFor(() => expect(starts).toHaveLength(1));
    expect(starts[0]).toMatchObject({ prompt: "Fix it", projectId: "tesseract", agent: "opencode", providerId: "opencode", model: "opencode/big-pickle" });
  });
});
