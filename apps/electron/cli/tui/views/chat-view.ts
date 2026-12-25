import { questionTabLabel, type AgentRunEvent, type AgentRunMode } from "@tesseract/protocol";
import { formatBytes } from "../../../src/core/attachments";
import { padEnd, padStart, sliceColumns, style, truncate, visibleWidth, wrapText } from "../ansi";
import { GLYPHS, LAYOUT, MODE_COLOR_KEY, TOAST_COLOR_KEY } from "../constants";
import { formatIncognito } from "../hooks/use-chat";
import { composerAttachments, composerLineInfo } from "../hooks/use-composer";
import { TUI_LABELS } from "../labels";
import { renderMarkdown } from "../markdown";
import {
  clampScroll,
  fillLine,
  renderBadge,
  renderBox,
  renderInputLine,
  renderScrollbar,
  renderSelectableList,
  renderStatusline,
  scrollPercentLabel,
} from "../primitives";
import type {
  AutocompleteItem,
  ChatState,
  ChatTurn,
  ComposerState,
  RenderContext,
  Toast,
  TuiTheme,
} from "../types";

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const secs = Math.floor(ms / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  return `${mins}m${secs % 60}s`;
}

function formatTokens(tokens: number): string {
  if (tokens < 1000) return `${tokens}tok`;
  return `${(tokens / 1000).toFixed(1)}k`;
}

function modeAccent(theme: TuiTheme, mode: AgentRunMode): string {
  return theme[MODE_COLOR_KEY[mode]];
}

function composerBorderColor(theme: TuiTheme, state: ChatState, composer: ComposerState): string {
  if (composer.vimMode && composer.mode === "insert") return theme.red;
  return modeAccent(theme, state.mode);
}

function renderEmptyHero(width: number, theme: TuiTheme): string[] {
  const innerWidth = Math.max(16, Math.min(width - 4, LAYOUT.modalMaxWidth));
  const content: string[] = [
    style(`${GLYPHS.brand} ${TUI_LABELS.appName}`, { fg: theme.accent, bold: true, depth: theme.depth }),
    style(TUI_LABELS.emptyChatTitle, { fg: theme.fg, bold: true, depth: theme.depth }),
    "",
    ...TUI_LABELS.emptyChatHints.flatMap((hint) =>
      wrapText(hint, Math.max(8, innerWidth - 4)).map((line) =>
        style(line, { fg: theme.fgMuted, depth: theme.depth }),
      ),
    ),
  ];
  return ["", ...renderBox(content, innerWidth, theme, { borderColor: theme.border, bg: theme.surface })];
}

function renderToolEvent(
  event: Extract<AgentRunEvent, { kind: "tool_use" | "tool_result" }>,
  width: number,
  theme: TuiTheme,
): string[] {
  const isResult = event.kind === "tool_result";
  const badgeColor = isResult ? (event.isError ? theme.red : theme.green) : theme.blue;
  const badgeLabel = isResult ? (event.isError ? TUI_LABELS.toolErr : TUI_LABELS.toolOk) : event.tool;
  const title = isResult ? (event.tool ?? TUI_LABELS.assistant) : event.tool;
  const header = `${renderBadge(badgeLabel, badgeColor, theme)} ${style(title, { fg: theme.fg, bold: true, depth: theme.depth })}`;
  const clippedSummary =
    event.summary.length > LAYOUT.toolPreviewChars
      ? `${event.summary.slice(0, LAYOUT.toolPreviewChars - 1)}…`
      : event.summary;
  const wrapped = clippedSummary ? wrapText(clippedSummary, Math.max(8, width - 6)).slice(0, LAYOUT.toolPreviewLines) : [];
  const body = [header, ...wrapped.map((line) => style(line, { fg: isResult && event.isError ? theme.red : theme.fgMuted, depth: theme.depth }))];
  return renderBox(body, Math.max(12, width - 2), theme, {
    borderColor: isResult && event.isError ? theme.red : theme.border,
    bg: theme.bgDim,
  });
}

function renderTurnLines(turn: ChatTurn, state: ChatState, width: number, theme: TuiTheme): string[] {
  const lines: string[] = [];
  const safeWidth = Math.max(12, width);

  if (turn.role === "system") {
    for (const row of wrapText(`${GLYPHS.bullet} ${turn.text}`, safeWidth)) {
      lines.push(style(row, { fg: theme.fgDim, italic: true, depth: theme.depth }));
    }
    return lines;
  }

  if (turn.role === "user") {
    const bar = style(GLYPHS.barLeft, { fg: theme.accent, depth: theme.depth });
    lines.push(`${bar} ${style(`${GLYPHS.user} ${TUI_LABELS.you}`, { fg: theme.accent, bold: true, depth: theme.depth })}`);
    for (const row of wrapText(turn.text, Math.max(8, safeWidth - 2))) {
      lines.push(`${bar} ${style(row, { fg: theme.fg, depth: theme.depth })}`);
    }
    if (turn.attachments?.length) {
      const names = turn.attachments.map((name) => formatIncognito(name, state.incognito)).join(", ");
      lines.push(`${bar} ${style(truncate(`${GLYPHS.attachment} ${names}`, Math.max(8, safeWidth - 2)), { fg: theme.fgMuted, depth: theme.depth })}`);
    }
    lines.push("");
    return lines;
  }

  const headerParts = [
    style(`${GLYPHS.assistant} ${turn.agent ?? state.agent}`, { fg: theme.purple, bold: true, depth: theme.depth }),
  ];
  if (turn.model) headerParts.push(style(turn.model, { fg: theme.fgMuted, depth: theme.depth }));
  if (turn.durationMs !== null && turn.durationMs !== undefined) {
    headerParts.push(style(formatDuration(turn.durationMs), { fg: theme.fgDim, depth: theme.depth }));
  }
  if (turn.tokens !== null && turn.tokens !== undefined) {
    headerParts.push(style(formatTokens(turn.tokens), { fg: theme.fgDim, depth: theme.depth }));
  }
  lines.push(headerParts.join(" "));

  const hasTextEvents = turn.events.some((ev) => ev.kind === "text");
  if (turn.events.length > 0) {
    let textBuffer = "";
    const flushText = () => {
      if (!textBuffer) return;
      lines.push(...renderMarkdown(textBuffer, safeWidth, theme));
      textBuffer = "";
    };
    for (const event of turn.events) {
      if (event.kind === "text") {
        textBuffer += event.text;
        continue;
      }
      flushText();
      if (event.kind === "thinking") {
        if (!state.showThinking) continue;
        lines.push(style(`${GLYPHS.collapsed} ${TUI_LABELS.thinking}`, { fg: theme.fgDim, italic: true, depth: theme.depth }));
        for (const row of wrapText(event.text, Math.max(8, safeWidth - 2))) {
          lines.push(`  ${style(row, { fg: theme.fgDim, italic: true, depth: theme.depth })}`);
        }
      } else if (event.kind === "tool_use" || event.kind === "tool_result") {
        if (!state.showTools) continue;
        lines.push(...renderToolEvent(event, safeWidth, theme));
      } else if (event.kind === "system") {
        lines.push(style(`${GLYPHS.bullet} ${event.text}`, { fg: theme.fgDim, depth: theme.depth }));
      }
    }
    flushText();
  }

  if (!hasTextEvents && turn.text) {
    lines.push(...renderMarkdown(turn.text, safeWidth, theme));
  }

  if (turn.error) {
    lines.push(style(`${GLYPHS.dot} ${turn.error}`, { fg: theme.red, depth: theme.depth }));
  }

  lines.push("");
  return lines;
}

function renderQuestionCard(state: ChatState, width: number, theme: TuiTheme): string[] {
  const question = state.question;
  if (!question) return [];
  const item = question.question.questions[question.tabIndex];
  const draft = question.drafts[question.tabIndex];
  if (!item || !draft) return [];

  const innerWidth = Math.max(12, width - 4);
  const body: string[] = [];
  const tabs = question.question.questions.map((q, idx) => {
    const label = questionTabLabel(q, idx);
    return idx === question.tabIndex
      ? renderBadge(label, theme.accent, theme)
      : style(` ${label} `, { fg: theme.fgMuted, depth: theme.depth });
  });
  body.push(`${style(TUI_LABELS.questionTitle, { fg: theme.yellow, bold: true, depth: theme.depth })} ${tabs.join(" ")}`);
  for (const row of wrapText(item.question, innerWidth)) {
    body.push(style(row, { fg: theme.fg, bold: true, depth: theme.depth }));
  }
  body.push("");

  for (let i = 0; i < item.options.length; i += 1) {
    const option = item.options[i];
    if (!option) continue;
    const selected = draft.selected.includes(option.label);
    const focused = i === question.optionIndex && !question.typingOther;
    const mark = item.multiSelect
      ? selected ? GLYPHS.boxChecked : GLYPHS.boxUnchecked
      : selected ? GLYPHS.dot : GLYPHS.dotEmpty;
    const prefix = focused ? GLYPHS.active : " ";
    const row = `${prefix} ${mark} ${option.label}${option.description ? ` — ${option.description}` : ""}`;
    body.push(style(truncate(row, innerWidth), { fg: focused ? theme.accent : theme.fg, bold: focused, depth: theme.depth }));
  }

  const otherIndex = item.options.length;
  const otherFocused = question.optionIndex === otherIndex || question.typingOther;
  const otherMark = item.multiSelect
    ? draft.otherOpen ? GLYPHS.boxChecked : GLYPHS.boxUnchecked
    : draft.otherOpen ? GLYPHS.dot : GLYPHS.dotEmpty;
  body.push(
    style(
      truncate(`${otherFocused ? GLYPHS.active : " "} ${otherMark} ${TUI_LABELS.questionOtherLabel}`, innerWidth),
      { fg: otherFocused ? theme.accent : theme.fgMuted, bold: otherFocused, depth: theme.depth },
    ),
  );
  if (draft.otherOpen || question.typingOther) {
    body.push(renderInputLine(draft.other, draft.other.length, innerWidth, theme, { focused: question.typingOther }));
  }

  body.push("");
  body.push(style(truncate(TUI_LABELS.questionHint, innerWidth), { fg: theme.fgDim, depth: theme.depth }));
  return renderBox(body, Math.max(16, width - 2), theme, { borderColor: theme.yellow, bg: theme.surface });
}

export function buildChatLines(state: ChatState, width: number, theme: TuiTheme, tick: number): string[] {
  const safeWidth = Math.max(12, width);
  if (state.turns.length === 0 && !state.question && !state.activeRun) {
    return renderEmptyHero(safeWidth, theme);
  }
  const lines: string[] = [];
  for (const turn of state.turns) {
    lines.push(...renderTurnLines(turn, state, safeWidth, theme));
  }
  if (state.activeRun && state.activeRun.state === "running") {
    const spinner = GLYPHS.spinner[Math.abs(tick) % GLYPHS.spinner.length];
    const elapsed = state.startedAt ? ` ${formatDuration(Math.max(0, Date.now() - state.startedAt))}` : "";
    lines.push(
      style(`${spinner} ${TUI_LABELS.running}${elapsed}`, {
        fg: state.question ? theme.yellow : theme.cyan,
        depth: theme.depth,
      }),
    );
  }
  if (state.question) {
    lines.push("", ...renderQuestionCard(state, safeWidth, theme));
  }
  if (state.error) {
    lines.push(style(`${GLYPHS.dot} ${state.error}`, { fg: theme.red, depth: theme.depth }));
  }
  return lines;
}

function renderTopBar(state: ChatState, width: number, theme: TuiTheme, incognito: boolean): string {
  const projectLabel = state.project ? formatIncognito(state.project.name, incognito) : TUI_LABELS.noProject;
  const gitBranch = state.git?.branch ?? state.project?.git?.branch ?? null;
  const ahead = state.git?.ahead ?? state.project?.git?.ahead ?? 0;
  const behind = state.git?.behind ?? state.project?.git?.behind ?? 0;
  const dirty = state.git ? state.git.files.length : state.project?.git?.dirty ? 1 : 0;

  const leftParts = [
    style(`${GLYPHS.brand} ${TUI_LABELS.appName}`, { fg: theme.accent, bold: true, depth: theme.depth }),
    style(projectLabel, { fg: theme.fg, bold: true, depth: theme.depth }),
  ];
  if (gitBranch) {
    const counts = [
      ahead > 0 ? `${GLYPHS.up}${ahead}` : "",
      behind > 0 ? `${GLYPHS.down}${behind}` : "",
      dirty > 0 ? `*${dirty}` : "",
    ]
      .filter(Boolean)
      .join("");
    leftParts.push(style(`${gitBranch}${counts ? ` ${counts}` : ""}`, { fg: theme.cyan, depth: theme.depth }));
  }

  const rightParts = [
    renderBadge(`${state.providerId ?? state.agent}${state.model ? `/${state.model}` : ""}`, theme.purple, theme),
  ];
  if (state.effort) rightParts.push(style(state.effort, { fg: theme.fgMuted, depth: theme.depth }));
  rightParts.push(renderBadge(TUI_LABELS.modes[state.mode], modeAccent(theme, state.mode), theme));
  if (state.connection) {
    rightParts.push(style(state.connection.runtime, { fg: theme.fgDim, depth: theme.depth }));
  }
  const wsDot = style(GLYPHS.dot, { fg: state.wsConnected ? theme.green : theme.red, depth: theme.depth });
  rightParts.push(wsDot);

  return renderStatusline(leftParts, rightParts, width, theme, theme.bgDim);
}

function renderSidebarLines(state: ChatState, width: number, height: number, theme: TuiTheme, incognito: boolean): string[] {
  const lines: string[] = [];
  const heading = (label: string) => style(label, { fg: theme.accent, bold: true, depth: theme.depth });
  const dim = (text: string) => style(truncate(text, width - 2), { fg: theme.fgMuted, depth: theme.depth });

  lines.push(heading(TUI_LABELS.sidebar.session));
  lines.push(dim(state.sessionTitle ? formatIncognito(state.sessionTitle, incognito) : TUI_LABELS.sidebar.untitled));
  lines.push(dim(`${TUI_LABELS.sidebar.tokens}: ${formatTokens(state.totalTokens)}`));
  lines.push(dim(`${TUI_LABELS.sidebar.runs}: ${state.runs.length}`));
  lines.push("");

  lines.push(heading(TUI_LABELS.sidebar.changes));
  const files = state.git?.files ?? [];
  if (files.length === 0) {
    lines.push(dim(TUI_LABELS.sidebar.noChanges));
  } else {
    for (const file of files.slice(0, 6)) {
      const code = `${file.index}${file.worktree}`.trim() || "M";
      lines.push(style(truncate(`${code} ${formatIncognito(file.path, incognito)}`, width - 2), { fg: theme.yellow, depth: theme.depth }));
    }
    if (files.length > 6) lines.push(dim(`+${files.length - 6}`));
  }
  lines.push("");

  lines.push(heading(TUI_LABELS.sidebar.provider));
  lines.push(dim(state.providerId ?? state.agent));
  if (state.model) lines.push(dim(state.model));
  lines.push(dim(`${TUI_LABELS.sidebar.mode}: ${TUI_LABELS.modes[state.mode]}`));
  if (state.accountId) lines.push(dim(`${TUI_LABELS.sidebar.account}: ${state.accountId}`));
  if (state.connection) lines.push(dim(`${TUI_LABELS.sidebar.runtime}: ${formatIncognito(state.connection.name, incognito)}`));
  lines.push("");

  lines.push(heading(TUI_LABELS.sidebar.brain));
  lines.push(dim(`${state.selectedBrainIds.length}/${state.brainContexts.length}`));
  lines.push("");

  lines.push(heading(TUI_LABELS.sidebar.keys));
  for (const hint of TUI_LABELS.sidebar.hints) {
    lines.push(style(truncate(hint, width - 2), { fg: theme.fgDim, depth: theme.depth }));
  }

  return Array.from({ length: height }, (_, idx) => fillLine(` ${lines[idx] ?? ""}`, width, theme.bgDim, theme.depth));
}

function renderComposerBox(
  state: ChatState,
  composer: ComposerState,
  width: number,
  theme: TuiTheme,
): string[] {
  const { lines, row, col } = composerLineInfo(composer);
  const visibleRows = Math.min(LAYOUT.composerMaxRows, Math.max(LAYOUT.composerMinRows, lines.length));
  const startRow = Math.max(0, Math.min(row - visibleRows + 1, lines.length - visibleRows));
  const innerWidth = Math.max(8, width - 4);
  const running = state.activeRun?.state === "running";
  const placeholder = running
    ? TUI_LABELS.composerPlaceholderRunning
    : composer.vimMode && composer.mode === "normal"
      ? TUI_LABELS.composerPlaceholderNormal
      : TUI_LABELS.composerPlaceholder;

  const content: string[] = [];
  for (let i = 0; i < visibleRows; i += 1) {
    const lineIdx = startRow + i;
    const text = lines[lineIdx] ?? "";
    const isCursorRow = lineIdx === row;
    content.push(
      renderInputLine(text, isCursorRow ? col : text.length, innerWidth, theme, {
        focused: isCursorRow,
        placeholder: lines.length === 1 && !text && i === 0 ? placeholder : undefined,
      }),
    );
  }
  const attached = composerAttachments(composer.text, composer.attachments);
  if (attached.length > 0) {
    const summary = attached
      .map(({ token, file }) => `${token} ${formatIncognito(file.name, state.incognito)} ${formatBytes(file.size)}`)
      .join("  ");
    content.push(style(truncate(`${GLYPHS.attachment} ${summary}`, innerWidth), { fg: theme.cyan, depth: theme.depth }));
  }
  return renderBox(content, width, theme, {
    borderColor: composerBorderColor(theme, state, composer),
    bg: theme.surface,
  });
}

function renderBottomStatusline(
  state: ChatState,
  composer: ComposerState,
  scrollOffset: number,
  totalLines: number,
  viewportHeight: number,
  width: number,
  theme: TuiTheme,
  incognito: boolean,
): string {
  const modeTag = composer.vimMode
    ? composer.mode === "insert"
      ? renderBadge("[I]", theme.red, theme)
      : renderBadge("[N]", theme.blue, theme)
    : renderBadge("[I]", theme.accent, theme);
  const projectLabel = state.project ? formatIncognito(state.project.name, incognito) : TUI_LABELS.noProject;
  const branch = state.git?.branch ?? state.project?.git?.branch;
  const scrollPct = scrollPercentLabel(scrollOffset, totalLines, viewportHeight);
  const statusLabel = !state.wsConnected
    ? TUI_LABELS.offline
    : state.question
      ? TUI_LABELS.waiting
      : state.activeRun?.state === "running"
        ? TUI_LABELS.running
        : TUI_LABELS.idle;
  const statusColor = !state.wsConnected
    ? theme.red
    : state.question
      ? theme.yellow
      : state.activeRun?.state === "running"
        ? theme.cyan
        : theme.green;

  const left = [
    modeTag,
    style(projectLabel, { fg: theme.fg, bold: true, depth: theme.depth }),
    branch ? style(branch, { fg: theme.cyan, depth: theme.depth }) : "",
    style(scrollPct, { fg: theme.fgMuted, depth: theme.depth }),
  ];

  const right = [
    style(`${state.providerId ?? state.agent}${state.model ? `:${state.model}` : ""}`, { fg: theme.fgMuted, depth: theme.depth }),
    style(TUI_LABELS.modes[state.mode], { fg: modeAccent(theme, state.mode), depth: theme.depth }),
    style(`${GLYPHS.dot} ${statusLabel}`, { fg: statusColor, depth: theme.depth }),
    style(formatTokens(state.totalTokens), { fg: theme.fgDim, depth: theme.depth }),
    style("^X ?", { fg: theme.fgDim, depth: theme.depth }),
  ];

  return renderStatusline(left, right, width, theme, theme.bgDim);
}

function overlayToasts(lines: string[], toasts: readonly Toast[], width: number, theme: TuiTheme): string[] {
  if (toasts.length === 0 || lines.length <= 2) return lines;
  const next = [...lines];
  const visible = toasts.slice(-3);
  for (let i = 0; i < visible.length; i += 1) {
    const rowIdx = 1 + i;
    const baseRow = next[rowIdx];
    const toast = visible[i];
    if (rowIdx >= next.length - 1 || !baseRow || !toast) break;
    const color = theme[TOAST_COLOR_KEY[toast.kind]];
    const pill = ` ${style(`${GLYPHS.dot} ${truncate(toast.text, Math.max(10, width - 8))}`, { fg: color, bg: theme.elevated, depth: theme.depth })} `;
    const pillWidth = visibleWidth(pill);
    const keepWidth = Math.max(0, width - pillWidth);
    const leftSlice = padEnd(sliceColumns(baseRow, 0, keepWidth), keepWidth);
    next[rowIdx] = `${leftSlice}${pill}${padStart("", Math.max(0, width - keepWidth - pillWidth))}`;
  }
  return next;
}

export function renderChatView(
  state: ChatState,
  composer: ComposerState,
  autocomplete: readonly AutocompleteItem[],
  autocompleteIndex: number,
  ctx: RenderContext,
  toasts: readonly Toast[],
): string[] {
  const { width, height, theme, tick, incognito } = ctx;
  if (height <= 0) return [];
  if (height === 1) return [renderTopBar(state, width, theme, incognito)];

  const topBar = renderTopBar(state, width, theme, incognito);
  const composerLines = renderComposerBox(state, composer, width, theme);
  const fixedRows = 2 + composerLines.length;
  const maxPopupRows = Math.max(0, height - fixedRows - 3);
  const popupItemRows = autocomplete.length > 0 && maxPopupRows >= 3
    ? Math.min(autocomplete.length, LAYOUT.autocompleteMaxRows, maxPopupRows - 2)
    : 0;
  const popupLines =
    popupItemRows > 0
      ? renderBox(
          renderSelectableList(
            autocomplete.map((item) => ({
              primary: item.label,
              secondary: item.detail,
              badge: item.kind,
              badgeColor: item.kind === "file" ? theme.cyan : theme.purple,
            })),
            autocompleteIndex,
            Math.max(8, width - 4),
            popupItemRows,
            theme,
          ),
          width,
          theme,
          { borderColor: theme.border, bg: theme.elevated },
        )
      : [];

  const bodyHeight = Math.max(0, height - 2 - composerLines.length - popupLines.length);
  const showSidebar = state.sidebarOpen && width >= LAYOUT.sidebarBreakpoint;
  const sidebarWidth = showSidebar
    ? Math.min(LAYOUT.sidebarMaxWidth, Math.max(LAYOUT.sidebarMinWidth, LAYOUT.sidebarWidth))
    : 0;
  const mainWidth = showSidebar ? Math.max(12, width - sidebarWidth - 1) : width;
  const transcriptWidth = Math.max(8, mainWidth - 1);

  const allLines = buildChatLines(state, transcriptWidth, theme, tick);
  const effectiveOffset = state.autoScroll
    ? Math.max(0, allLines.length - bodyHeight)
    : clampScroll(state.scrollOffset, allLines.length, bodyHeight);
  const scrollbar = renderScrollbar(allLines.length, bodyHeight, effectiveOffset, bodyHeight, theme);
  const sidebar = showSidebar ? renderSidebarLines(state, sidebarWidth, bodyHeight, theme, incognito) : [];
  const divider = style(GLYPHS.vertical, { fg: theme.border, bg: theme.canvas, depth: theme.depth });

  const bodyLines: string[] = [];
  for (let i = 0; i < bodyHeight; i += 1) {
    const content = fillLine(allLines[effectiveOffset + i] ?? "", transcriptWidth, theme.canvas, theme.depth);
    const bar = scrollbar[i] ?? " ";
    if (showSidebar) {
      bodyLines.push(`${content}${bar}${divider}${sidebar[i] ?? ""}`);
    } else {
      bodyLines.push(`${content}${bar}`);
    }
  }

  const bottomBar = renderBottomStatusline(
    state,
    composer,
    effectiveOffset,
    allLines.length,
    bodyHeight,
    width,
    theme,
    incognito,
  );

  const combined = [topBar, ...bodyLines, ...popupLines, ...composerLines, bottomBar];
  const sized = combined.slice(0, height);
  while (sized.length < height) sized.push(fillLine("", width, theme.canvas, theme.depth));
  return overlayToasts(sized, toasts, width, theme);
}
