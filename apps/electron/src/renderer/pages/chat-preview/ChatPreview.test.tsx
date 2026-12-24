import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { sampleAgentRun } from "@tesseract/protocol/fixtures";
import { expect, it, vi } from "vitest";
import { ROUTES } from "../../app/routes";
import { CONVERSATION_LABELS } from "../../features/agents/labels";
import { emitFixtureEvent, overrideIpcFixtures } from "../../fixtures/registry";
import { renderRoutes } from "../../test/render";

it("shows the chat it is told to, read-only, and opens it in the main window", async () => {
  const openInMain = vi.fn();
  const rendererIdle = vi.fn();
  const undo = overrideIpcFixtures({ window: { openInMain }, app: { rendererIdle } });
  renderRoutes(ROUTES, "/preview");
  await screen.findByRole("main");
  await waitFor(() => expect(rendererIdle).toHaveBeenCalled());
  act(() => emitFixtureEvent("window", "preview", sampleAgentRun.id));
  const open = await screen.findByRole("button", { name: CONVERSATION_LABELS.openInMain });
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(open);
  await waitFor(() => expect(openInMain).toHaveBeenCalledExactlyOnceWith(sampleAgentRun.id));
  act(() => emitFixtureEvent("window", "preview", null));
  await waitFor(() => expect(screen.queryByRole("button", { name: CONVERSATION_LABELS.openInMain })).toBeNull());
  undo();
});
