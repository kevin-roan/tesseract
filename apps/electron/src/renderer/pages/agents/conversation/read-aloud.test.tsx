import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../../../shared/defaults";
import { useToastStore } from "../../../components/Toast";
import { speechApi } from "../../../features/speech/engine";
import { stopSpeech } from "../../../features/speech/player";
import { createTestEngine } from "../../../features/speech/test-engine";
import { CONVERSATION_RUNS, conversationDoneRun } from "../../../fixtures/agents-conversation/data";
import { overrideIpcFixtures } from "../../../fixtures/registry";
import { renderRoutes } from "../../../test/render";
import { ConversationView } from "./ConversationView";

const real = speechApi.engine;
const restores: (() => void)[] = [];
let test = createTestEngine();

beforeEach(() => {
  test = createTestEngine();
  speechApi.engine = test.engine;
});
afterEach(() => {
  act(stopSpeech);
  speechApi.engine = real;
  restores.splice(0).forEach((restore) => restore());
});

async function read() {
  renderRoutes([{ path: "/", element: <ConversationView runId={conversationDoneRun.id} runs={CONVERSATION_RUNS} names={{}} onSelectRun={vi.fn()} /> }], "/");
  await screen.findByText(/^Done in/);
  fireEvent.click(screen.getAllByRole("button", { name: "Read aloud" }).at(-1)!);
  await waitFor(() => expect(test.spoken.length).toBeGreaterThan(0));
}

describe("reading a reply aloud", () => {
  it("reads the reply with a bar to pause, skip and stop", async () => {
    await read();
    const bar = await screen.findByRole("region", { name: "Read aloud" });
    expect(bar.textContent).toContain(test.last().text);
    fireEvent.click(screen.getAllByRole("button", { name: "Pause reading" })[0]!);
    expect(test.last().signal.aborted).toBe(true);
    expect(screen.getAllByRole("button", { name: "Resume reading" })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Stop reading" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Read aloud" })).toBeNull());
  });

  it("saves the speed picked in the bar", async () => {
    const updateSettings = vi.fn((patch: object) => ({ ...DEFAULT_SETTINGS, ...patch }));
    restores.push(overrideIpcFixtures({ app: { settings: () => DEFAULT_SETTINGS, updateSettings } }));
    await read();
    fireEvent.click(await screen.findByRole("button", { name: "Reading speed" }));
    fireEvent.click(await screen.findByRole("option", { name: "1.5×" }));
    await waitFor(() => expect(updateSettings).toHaveBeenCalledWith({ readAloudRate: 1.5 }));
    await waitFor(() => expect(test.last().options.rate).toBe(1.5));
  });

  it("says why a reply couldn't be read", async () => {
    await read();
    await act(async () => test.last().fail("no voices"));
    await waitFor(() => expect(JSON.stringify(useToastStore.getState())).toContain("Couldn't read this aloud: no voices"));
  });
});
