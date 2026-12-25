import { describe, expect, it } from "vitest";
import { DEFAULT_CLI_PREFS, EVERFOREST_HARD_FALLBACK, LAYOUT } from "../constants";
import { createChatState, createQuestionState } from "../hooks/use-chat";
import { createComposerState } from "../hooks/use-composer";
import { TUI_LABELS } from "../labels";
import type { OverlayState, RenderContext, TuiTheme } from "../types";
import { buildChatLines, renderChatView } from "./chat-view";
import { filterPaletteCommands, renderActiveOverlay } from "./overlays";

const TEST_THEME: TuiTheme = {
  id: "everforest-hard",
  name: "Everforest Hard",
  mode: "dark",
  depth: "none",
  bg: EVERFOREST_HARD_FALLBACK.bg,
  canvas: EVERFOREST_HARD_FALLBACK.bg,
  bgDim: EVERFOREST_HARD_FALLBACK.bg_dim,
  surface: EVERFOREST_HARD_FALLBACK.bg1,
  elevated: EVERFOREST_HARD_FALLBACK.bg_hl,
  border: EVERFOREST_HARD_FALLBACK.gutter,
  gutter: EVERFOREST_HARD_FALLBACK.gutter,
  fg: EVERFOREST_HARD_FALLBACK.fg,
  fgMuted: EVERFOREST_HARD_FALLBACK.comment,
  fgDim: EVERFOREST_HARD_FALLBACK.grey0,
  accent: EVERFOREST_HARD_FALLBACK.green,
  red: EVERFOREST_HARD_FALLBACK.red,
  orange: EVERFOREST_HARD_FALLBACK.orange,
  yellow: EVERFOREST_HARD_FALLBACK.yellow,
  green: EVERFOREST_HARD_FALLBACK.green,
  cyan: EVERFOREST_HARD_FALLBACK.aqua,
  blue: EVERFOREST_HARD_FALLBACK.blue,
  purple: EVERFOREST_HARD_FALLBACK.purple,
  diffAddBg: "#2e3d34",
  diffDelBg: "#443033",
  diffAddWordBg: "#3d5444",
  diffDelWordBg: "#5d3b3f",
  diffHunkBg: "#323c41",
};

function makeCtx(width: number, height: number): RenderContext {
  return { width, height, theme: TEST_THEME, tick: 0, incognito: false };
}

describe("chat-view & overlays", () => {
  it("renders exact height, hides sidebar on narrow terminals, and shows sidebar when wide", () => {
    const state = {
      ...createChatState(DEFAULT_CLI_PREFS),
      wsConnected: true,
      project: {
        id: "retail-app",
        name: "retail-app",
        path: "/home/dev/retail-app",
        framework: "node" as const,
        packageManager: "bun" as const,
        scripts: [],
        dependenciesInstalled: true,
        buildTargets: [],
        git: { branch: "main", dirty: true, ahead: 1, behind: 0, lastCommit: null },
        confidential: false,
        claudeAccountId: null,
        runtime: "host" as const,
      },
    };
    const composer = createComposerState(true);

    const wide = renderChatView(state, composer, [], 0, makeCtx(LAYOUT.sidebarBreakpoint + 20, 30), []);
    expect(wide).toHaveLength(30);
    expect(wide.join("\n")).toContain(TUI_LABELS.sidebar.session);
    expect(wide[29]).toContain("[N]");

    const narrow = renderChatView(state, composer, [], 0, makeCtx(LAYOUT.sidebarBreakpoint - 10, 24), []);
    expect(narrow).toHaveLength(24);
    expect(narrow.join("\n")).not.toContain(TUI_LABELS.sidebar.changes);
  });

  it("renders autocomplete popup and AskUserQuestion card", () => {
    const state = createChatState(DEFAULT_CLI_PREFS);
    const questionState = createQuestionState({
      id: "run_q",
      projectId: "retail-app",
      prompt: "Check config",
      title: null,
      mode: "plan",
      agent: "claude",
      providerId: "claude",
      model: "sonnet",
      effort: null,
      attachments: [],
      sessionId: "sess_q",
      claudeAccountId: null,
      state: "running",
      startedAt: "2026-12-25T10:00:00.000Z",
      endedAt: null,
      usage: null,
      result: null,
      error: null,
      archivedAt: null,
      pendingQuestion: {
        id: "q_1",
        questions: [
          {
            question: "Choose environment",
            header: "Env",
            multiSelect: false,
            options: [{ label: "staging", description: "Staging env" }],
          },
        ],
      },
    });
    const chatLines = buildChatLines({ ...state, question: questionState }, 72, TEST_THEME, 0);
    expect(chatLines.join("\n")).toContain("Choose environment");
    expect(chatLines.join("\n")).toContain("staging");

    const rendered = renderChatView(
      state,
      createComposerState(false),
      [{ id: "cmd:diff", label: "/diff", detail: "Open diff view", insert: "/diff", kind: "slash" }],
      0,
      makeCtx(100, 28),
      [{ id: 1, kind: "success", text: "Saved", expiresAt: Date.now() + 3000 }],
    );
    expect(rendered).toHaveLength(28);
    expect(rendered.join("\n")).toContain("/diff");
    expect(rendered.join("\n")).toContain("Saved");
  });

  it("filters palette commands and renders key overlays preserving height", () => {
    expect(filterPaletteCommands("diff").some((cmd) => cmd.id === "diff")).toBe(true);

    const chat = createChatState(DEFAULT_CLI_PREFS);
    const ctx = makeCtx(100, 30);
    const base = renderChatView(chat, createComposerState(false), [], 0, ctx, []);
    const themes = [
      { id: "everforest-hard", name: "Everforest Hard", mode: "dark" },
      { id: "light", name: "Light", mode: "light" },
    ];

    const overlays: OverlayState[] = [
      { kind: "palette", query: "diff", index: 0 },
      {
        kind: "projects",
        tab: "folders",
        query: "",
        index: 0,
        folders: {
          path: "/home/dev",
          parent: "/",
          home: "/home/dev",
          entries: [{ name: "northwind", path: "/home/dev/northwind", git: true, projectId: null }],
        },
        loadingFolders: false,
        folderError: null,
      },
      {
        kind: "settings",
        section: "appearance",
        index: 0,
        editingKey: null,
        editValue: "",
        editCursor: 0,
        items: [
          {
            key: "theme",
            section: "appearance",
            label: "Theme",
            description: "Active color palette",
            kind: "enum",
            value: "everforest-hard",
          },
        ],
      },
      { kind: "theme", index: 0, previousTheme: "everforest-dark" },
      { kind: "help" },
      { kind: "confirm", title: "Quit", detail: "Exit CLI?", action: "quit" },
    ];

    for (const overlay of overlays) {
      const out = renderActiveOverlay(base, overlay, chat, themes, "everforest-hard", ctx);
      expect(out).toHaveLength(ctx.height);
    }

    expect(renderActiveOverlay(base, overlays[0]!, chat, themes, "everforest-hard", ctx).join("\n")).toContain(
      TUI_LABELS.overlays.palette,
    );
    expect(renderActiveOverlay(base, overlays[1]!, chat, themes, "everforest-hard", ctx).join("\n")).toContain("northwind");
    expect(renderActiveOverlay(base, overlays[4]!, chat, themes, "everforest-hard", ctx).join("\n")).toContain(
      TUI_LABELS.overlays.help,
    );
  });
});
