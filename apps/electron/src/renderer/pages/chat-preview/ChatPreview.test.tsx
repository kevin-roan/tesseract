import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { sampleAgentRun } from "@tesseract/protocol/fixtures";
import { expect, it, vi } from "vitest";
import { ROUTES } from "../../app/routes";
import { CONVERSATION_LABELS } from "../../features/agents/labels";
import { emitFixtureEvent, overrideIpcFixtures } from "../../fixtures/registry";
import { renderRoutes } from "../../test/render";

it("shows the chat it is told to with a reply box, reports a draft, and opens it in the main window", async () => {
  const openInMain = vi.fn();
  const previewState = vi.fn();
  const rendererIdle = vi.fn();
  const undo = overrideIpcFixtures({ window: { openInMain, previewState }, app: { rendererIdle } });
  renderRoutes(ROUTES, "/preview");
  await screen.findByRole("main");
  await waitFor(() => expect(rendererIdle).toHaveBeenCalled());
  act(() => emitFixtureEvent("window", "preview", sampleAgentRun.id));
  const open = await screen.findByRole("button", { name: CONVERSATION_LABELS.openInMain });
  const input = await screen.findByRole("textbox");
  await waitFor(() => expect(previewState).toHaveBeenLastCalledWith(sampleAgentRun.id, false));
  fireEvent.change(input, { target: { value: "And the tests?" } });
  await waitFor(() => expect(previewState).toHaveBeenLastCalledWith(sampleAgentRun.id, true));
  fireEvent.click(open);
  await waitFor(() => expect(openInMain).toHaveBeenCalledExactlyOnceWith(sampleAgentRun.id));
  act(() => emitFixtureEvent("window", "preview", null));
  await waitFor(() => expect(screen.queryByRole("button", { name: CONVERSATION_LABELS.openInMain })).toBeNull());
  undo();
});
