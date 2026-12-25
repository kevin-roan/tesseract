import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HANDOFF_PROMPT, routePatterns, StartAgentRunSchema, type AgentRun, type ProviderSettings, type StartAgentRun } from "@tesseract/protocol";
import { sampleProviderSettings } from "@tesseract/protocol/fixtures";
import { MotionGlobalConfig } from "motion/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { runKeyCommand } from "../../../app/shortcuts/command-bus";
import { HANDOFF_LABELS as L } from "../../../features/agents/labels";
import { conversationDoneRun, conversationFailedRun, conversationNoSessionRun, conversationRunningRun } from "../../../fixtures/agents-conversation/data";
import { httpFixtures } from "../../../fixtures/registry";
import { reply, type HttpFixtureRoute } from "../../../fixtures/types";
import { renderRoutes } from "../../../test/render";
import { ConversationView } from "./ConversationView";

const settings: ProviderSettings = {
  ...sampleProviderSettings,
  handoff: true,
  providers: sampleProviderSettings.providers.map((provider) =>
    provider.id === "antigravity" ? { ...provider, enabled: true, state: "ready" as const } : provider.id === "claude" ? { ...provider, name: "Claude Main" } : provider,
  ),
};
const { handoff: _unsupported, ...oldSettings } = settings;
const onlyClaude: ProviderSettings = { ...settings, providers: settings.providers.map((provider) => (provider.id === "claude" ? provider : { ...provider, enabled: false })) };

const limitReset = new Date(Date.now() + 3_600_000).toISOString();
const limited: AgentRun = { ...conversationFailedRun, error: "You've hit your 5-hour limit", limitResetsAt: limitReset, autoResumeAt: limitReset };
const antigravity = { agent: "antigravity", providerId: "antigravity" } as const;
const copied = { ...antigravity, claudeAccountId: null, forkedFromRunId: conversationFailedRun.id, forkedFromSessionId: conversationFailedRun.sessionId };
const started: AgentRun = { ...conversationRunningRun, ...copied, id: "run_copy", projectId: "tesseract", sessionId: null };
const stoppedCopy: AgentRun = { ...started, id: "run_copy_stopped", prompt: "Finish the layout", state: "cancelled", startedAt: conversationDoneRun.startedAt, endedAt: conversationDoneRun.endedAt };

describe("continuing a chat with another provider", () => {
  const starts: StartAgentRun[] = [];
  const changes: string[] = [];
  const skip = MotionGlobalConfig.skipAnimations;
  let served: readonly AgentRun[] = [];
  let provided: ProviderSettings = settings;
  let refusal: string | null = null;
  let failingReads = 0;
  let fixtures = 0;

  beforeAll(() => {
    MotionGlobalConfig.skipAnimations = true;
  });
  afterAll(() => {
    MotionGlobalConfig.skipAnimations = skip;
  });
  beforeEach(() => {
    starts.length = 0;
    changes.length = 0;
    provided = settings;
    refusal = null;
    failingReads = 0;
    const change = (name: string) => () => {
      changes.push(name);
      return { count: 1 };
    };
    const added: HttpFixtureRoute[] = [
      { method: "GET", path: routePatterns.rest.providers, respond: () => provided },
      {
        method: "GET",
        path: routePatterns.rest.agentRun,
        respond: ({ params }) => {
          if (params[0] === conversationFailedRun.id && failingReads > 0) {
            failingReads -= 1;
            return reply(500, { error: { code: "internal", message: "Try again" } });
          }
          return { ...served.find(({ id }) => id === params[0]), events: [] };
        },
      },
      {
        method: "POST",
        path: routePatterns.rest.agentRuns,
        respond: ({ body }) => {
          starts.push(StartAgentRunSchema.parse(body));
          return refusal ? reply(409, { error: { code: "conflict", message: refusal } }) : started;
        },
      },
      { method: "POST", path: routePatterns.rest.agentRunsArchive, respond: change("archive") },
      { method: "POST", path: routePatterns.rest.agentRunAutoResume, respond: change("auto-resume") },
      { method: "DELETE", path: routePatterns.rest.agentRun, respond: change("cancel") },
    ];
    fixtures = added.length;
    httpFixtures.unshift(...added);
  });
  afterEach(() => {
    httpFixtures.splice(0, fixtures);
  });

  const show = (run: AgentRun, runs: readonly AgentRun[] = [run], all: readonly AgentRun[] = runs) => {
    const onSelectRun = vi.fn();
    const onRunChanged = vi.fn();
    served = all;
    renderRoutes([{ path: "/", element: <ConversationView runId={run.id} run={run} runs={runs} names={{}} onSelectRun={onSelectRun} onRunChanged={onRunChanged} /> }], "/");
    return { onSelectRun, onRunChanged };
  };
  const composer = () => screen.getByRole("textbox", { name: /^Ask anything/, hidden: true }) as HTMLTextAreaElement;
  const openFromNotice = async () => {
    fireEvent.click(await screen.findByRole("button", { name: L.action }));
    return within(await screen.findByRole("dialog", { name: L.title }));
  };
  const choose = async (dialog: ReturnType<typeof within>, name: string) => {
    fireEvent.click(dialog.getByRole("radio", { name: new RegExp(`^${name}`) }));
    return (await dialog.findByRole("textbox", { name: L.message(name) })) as HTMLTextAreaElement;
  };
  const openMenu = async () => {
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    await screen.findAllByRole("menuitem");
  };
  const expectNotOffered = async () => {
    await waitFor(() => expect(screen.getByRole("button", { name: "Provider and model" }).textContent).toContain("Claude Main"));
    act(() => void runKeyCommand("chatHandoff"));
    expect(screen.queryByRole("dialog", { name: L.title })).toBeNull();
    expect(screen.queryByText(L.notice)).toBeNull();
    await openMenu();
    expect(screen.queryByRole("menuitem", { name: L.menu })).toBeNull();
  };

  it("offers it on a failed chat and says what is copied and where the text goes", async () => {
    show(conversationFailedRun);
    expect(await screen.findByText(L.notice)).toBeTruthy();
    const dialog = await openFromNotice();
    expect(dialog.getAllByRole("radio").map((row) => row.textContent)).toEqual(["OpenCode", "Antigravity", "Codex Work"]);
    const message = await choose(dialog, "Antigravity");
    expect(message.value).toBe(HANDOFF_PROMPT);
    expect(dialog.getByText(/copied to Antigravity as a new chat, and its text is sent to Antigravity\. The original chat and its history stay as they are\./)).toBeTruthy();
    expect(dialog.queryByText(L.stopsResume)).toBeNull();
    expect(starts).toEqual([]);
  });

  it("offers it beside the wait for a usage limit, and says that the wait ends", async () => {
    show(limited);
    expect(await screen.findByText(/^Usage limit reached/)).toBeTruthy();
    const dialog = await openFromNotice();
    expect(dialog.getByText(L.stopsResume)).toBeTruthy();
  });

  it("offers it when the chat's own provider was turned off", async () => {
    provided = { ...settings, providers: settings.providers.map((provider) => (provider.id === "claude" ? { ...provider, enabled: false } : provider)) };
    show(conversationDoneRun);
    expect(await screen.findByText("Claude Main is turned off")).toBeTruthy();
    expect(await screen.findByText(L.notice)).toBeTruthy();
  });

  it("keeps it in the menu and on the shortcut of a finished chat, without a notice", async () => {
    show(conversationDoneRun);
    await waitFor(() => expect(screen.getByRole("button", { name: "Provider and model" }).textContent).toContain("Claude Main"));
    await openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: L.menu }));
    const dialog = within(await screen.findByRole("dialog", { name: L.title }));
    expect(screen.queryByText(L.notice)).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: L.cancel }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: L.title })).toBeNull());
    act(() => void runKeyCommand("chatHandoff"));
    expect(await screen.findByRole("dialog", { name: L.title })).toBeTruthy();
    expect(starts).toEqual([]);
  });

  it("hides it while the chat works", async () => {
    show(conversationRunningRun);
    await expectNotOffered();
  });

  it("hides it when no other provider is ready", async () => {
    provided = onlyClaude;
    show(conversationFailedRun);
    await expectNotOffered();
  });

  it("hides it on a controller that cannot copy chats", async () => {
    provided = oldSettings;
    show(conversationFailedRun);
    await expectNotOffered();
  });

  it("hides it for a run that never got a session", async () => {
    show(conversationNoSessionRun);
    await expectNotOffered();
  });

  it("never offers a confidential project's Claude chat to another provider", async () => {
    show({ ...conversationFailedRun, projectId: "northwind" });
    await expectNotOffered();
  });

  it("offers only Claude for a confidential project", async () => {
    show({ ...conversationFailedRun, ...antigravity, claudeAccountId: null, projectId: "northwind" });
    const dialog = await openFromNotice();
    expect(dialog.getAllByRole("radio").map((row) => row.textContent)).toEqual(["Claude Main"]);
  });

  it("sends the draft to the chosen provider, opens the new chat and leaves the original alone", async () => {
    const { onSelectRun, onRunChanged } = show(limited);
    fireEvent.change(composer(), { target: { value: "Finish the layout" } });
    const dialog = await openFromNotice();
    const message = await choose(dialog, "Antigravity");
    expect(message.value).toBe("Finish the layout");
    fireEvent.change(message, { target: { value: "Finish the layout and test it" } });
    fireEvent.click(dialog.getByRole("button", { name: L.confirm }));
    await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith(started.id));
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ prompt: "Finish the layout and test it", projectId: "tesseract", ...antigravity, handoff: { runId: limited.id } });
    expect(starts[0]!.fork).toBeUndefined();
    expect(starts[0]!.resumeSessionId).toBeUndefined();
    expect(starts[0]!.model).toBeUndefined();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: L.title })).toBeNull());
    expect(composer().value).toBe("");
    expect(changes).toEqual([]);
    expect(onRunChanged).toHaveBeenCalledWith(expect.objectContaining({ id: started.id }));
    expect(onRunChanged).not.toHaveBeenCalledWith(expect.objectContaining({ id: limited.id, archivedAt: expect.any(String) }));
  });

  it("keeps a failure in the dialog and the draft in the message box", async () => {
    refusal = "Antigravity is signed out";
    const { onSelectRun } = show(conversationFailedRun);
    fireEvent.change(composer(), { target: { value: "Finish the layout" } });
    const dialog = await openFromNotice();
    const message = await choose(dialog, "Antigravity");
    fireEvent.click(dialog.getByRole("button", { name: L.confirm }));
    expect(await dialog.findByText(/^Couldn't copy the chat: .*Antigravity is signed out/)).toBeTruthy();
    expect(message.value).toBe("Finish the layout");
    expect(onSelectRun).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: L.cancel }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: L.title })).toBeNull());
    expect(composer().value).toBe("Finish the layout");
  });

  it("marks where the copy went on with the other provider", async () => {
    show(started, [conversationFailedRun, started]);
    expect(await screen.findByText(L.switched("Antigravity"))).toBeTruthy();
    expect(screen.getAllByText(conversationFailedRun.prompt).length).toBeGreaterThan(0);
  });

  describe("rerunning the copy's first turn", () => {
    const rerun = async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Edit and rerun" }));
      fireEvent.change(composer(), { target: { value: "Once more" } });
      fireEvent.keyDown(composer(), { key: "Enter" });
    };
    const expectCopiedAgain = () => {
      expect(starts).toHaveLength(1);
      expect(starts[0]).toMatchObject({ prompt: "Once more", ...antigravity, handoff: { runId: conversationFailedRun.id } });
      expect(starts[0]!.fork).toBeUndefined();
      expect(starts[0]!.resumeSessionId).toBeUndefined();
    };

    it("copies the original again", async () => {
      const { onSelectRun } = show(stoppedCopy, [conversationFailedRun, stoppedCopy]);
      await rerun();
      await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith(started.id));
      expectCopiedAgain();
    });

    it("looks the original up when it is not in the list", async () => {
      failingReads = 1;
      const { onSelectRun } = show(stoppedCopy, [stoppedCopy], [conversationFailedRun, stoppedCopy]);
      await waitFor(() => expect(failingReads).toBe(0));
      await rerun();
      await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith(started.id));
      expectCopiedAgain();
    });

    it("starts nothing and keeps the text when the original cannot be read", async () => {
      failingReads = Number.POSITIVE_INFINITY;
      const { onSelectRun } = show(stoppedCopy, [stoppedCopy], [conversationFailedRun, stoppedCopy]);
      await rerun();
      expect(await screen.findByText(/Try again/)).toBeTruthy();
      expect(starts).toEqual([]);
      expect(onSelectRun).not.toHaveBeenCalled();
      expect(composer().value).toBe("Once more");
    });
  });
});
