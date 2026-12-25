import { enabledProviders, pickableModels, providerEfforts } from "@tesseract/protocol";
import { padEnd, style, truncate } from "../ansi";
import { AGENT_MODE_CYCLE, GLYPHS, LAYOUT, PALETTE_COMMANDS, SETTING_SECTIONS } from "../constants";
import { canForkActiveChat, formatIncognito } from "../hooks/use-chat";
import { TUI_LABELS } from "../labels";
import { renderBadge, renderBox, renderInputLine, renderOverlay, renderSelectableList } from "../primitives";
import type { ChatState, OverlayState, PaletteCommand, RenderContext, SettingItem, TuiTheme } from "../types";

export interface ThemeListEntry {
  id: string;
  name: string;
  mode: string;
}

function fuzzyScore(text: string, query: string): number {
  const haystack = text.toLowerCase();
  const needle = query.toLowerCase();
  if (!needle) return 0;
  if (haystack.startsWith(needle)) return 3;
  if (haystack.includes(needle)) return 2;
  let idx = 0;
  for (let i = 0; i < haystack.length && idx < needle.length; i += 1) {
    if (haystack[i] === needle[idx]) idx += 1;
  }
  return idx === needle.length ? 1 : 0;
}

export function filterPaletteCommands(query: string): PaletteCommand[] {
  const trimmed = query.trim();
  if (!trimmed) return [...PALETTE_COMMANDS];
  const scored: Array<{ cmd: PaletteCommand; score: number }> = [];
  for (const cmd of PALETTE_COMMANDS) {
    const score = Math.max(
      fuzzyScore(cmd.label, trimmed),
      cmd.slash ? fuzzyScore(cmd.slash, trimmed) : 0,
      fuzzyScore(cmd.section, trimmed),
      cmd.detail ? fuzzyScore(cmd.detail, trimmed) : 0,
    );
    if (score > 0) scored.push({ cmd, score });
  }
  scored.sort((a, b) => b.score - a.score || a.cmd.label.localeCompare(b.cmd.label));
  return scored.map((entry) => entry.cmd);
}

function modalFrame(title: string, content: string[], width: number, theme: TuiTheme, hint?: string): string[] {
  const header = style(`${GLYPHS.brand} ${title}`, { fg: theme.accent, bold: true, depth: theme.depth });
  const body = [header, "", ...content];
  if (hint) {
    body.push("", style(truncate(hint, Math.max(10, width - 4)), { fg: theme.fgDim, depth: theme.depth }));
  }
  return renderBox(body, width, theme, { borderColor: theme.accent, bg: theme.elevated });
}

function emptyNotice(width: number, theme: TuiTheme): string {
  return style(truncate(TUI_LABELS.overlays.emptyFilter, width), { fg: theme.fgMuted, italic: true, depth: theme.depth });
}

function buildPaletteModal(overlay: Extract<OverlayState, { kind: "palette" }>, innerWidth: number, maxRows: number, theme: TuiTheme): string[] {
  const matches = filterPaletteCommands(overlay.query);
  const input = renderInputLine(overlay.query, overlay.query.length, innerWidth, theme, { focused: true });
  const list = matches.length > 0
    ? renderSelectableList(
        matches.map((cmd) => ({
          primary: cmd.label,
          secondary: [cmd.section, cmd.shortcut].filter(Boolean).join(" · "),
          badge: cmd.slash,
        })),
        overlay.index,
        innerWidth,
        Math.max(1, maxRows - 2),
        theme,
      )
    : [emptyNotice(innerWidth, theme)];
  return modalFrame(TUI_LABELS.overlays.palette, [input, "", ...list], innerWidth + 4, theme, TUI_LABELS.overlays.searchHint);
}

function buildProjectsModal(
  overlay: Extract<OverlayState, { kind: "projects" }>,
  chat: ChatState,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
  incognito: boolean,
): string[] {
  const projectsTab = overlay.tab === "projects"
    ? renderBadge(TUI_LABELS.overlays.projects, theme.accent, theme)
    : style(` ${TUI_LABELS.overlays.projects} `, { fg: theme.fgMuted, depth: theme.depth });
  const foldersTab = overlay.tab === "folders"
    ? renderBadge(TUI_LABELS.overlays.folders, theme.accent, theme)
    : style(` ${TUI_LABELS.overlays.folders} `, { fg: theme.fgMuted, depth: theme.depth });
  const input = renderInputLine(overlay.query, overlay.query.length, innerWidth, theme, { focused: true });
  const content: string[] = [`${projectsTab} ${foldersTab}`, input, ""];

  if (overlay.tab === "projects") {
    const q = overlay.query.trim().toLowerCase();
    const filtered = chat.projects.filter(
      (project) => !q || project.name.toLowerCase().includes(q) || project.path.toLowerCase().includes(q),
    );
    if (filtered.length === 0) {
      content.push(emptyNotice(innerWidth, theme));
    } else {
      content.push(
        ...renderSelectableList(
          filtered.map((project) => {
            const badges = [
              project.runtime,
              project.git?.branch ?? "",
              project.source === "claude" ? TUI_LABELS.overlays.claudeSourceBadge : "",
              project.hidden ? TUI_LABELS.overlays.hiddenBadge : "",
            ]
              .filter(Boolean)
              .join(" · ");
            return {
              primary: formatIncognito(project.name, incognito),
              secondary: `${formatIncognito(project.path, incognito)}${badges ? ` (${badges})` : ""}`,
              badge: project.git?.dirty ? "*" : undefined,
              badgeColor: theme.yellow,
              active: project.id === chat.project?.id,
              checked: project.id === chat.project?.id,
            };
          }),
          overlay.index,
          innerWidth,
          Math.max(1, maxRows - 4),
          theme,
        ),
      );
    }
  } else if (overlay.loadingFolders) {
    content.push(style(TUI_LABELS.overlays.loadingFolders, { fg: theme.fgMuted, depth: theme.depth }));
  } else if (overlay.folderError) {
    content.push(style(overlay.folderError, { fg: theme.red, depth: theme.depth }));
  } else if (overlay.folders) {
    content.push(style(truncate(formatIncognito(overlay.folders.path, incognito), innerWidth), { fg: theme.cyan, depth: theme.depth }));
    const entries: Array<{ primary: string; secondary: string; badge?: string; badgeColor?: string }> = [];
    if (overlay.folders.parent) {
      entries.push({ primary: TUI_LABELS.overlays.parentFolder, secondary: formatIncognito(overlay.folders.parent, incognito) });
    }
    const q = overlay.query.trim().toLowerCase();
    for (const entry of overlay.folders.entries) {
      if (q && !entry.name.toLowerCase().includes(q)) continue;
      const tags = [
        entry.git ? TUI_LABELS.overlays.gitBadge : "",
        entry.projectId ? TUI_LABELS.overlays.linkedBadge : "",
      ].filter(Boolean);
      entries.push({
        primary: formatIncognito(entry.name, incognito),
        secondary: tags.join(" · "),
        badge: entry.git ? TUI_LABELS.overlays.gitBadge : undefined,
        badgeColor: theme.cyan,
      });
    }
    content.push(
      ...(entries.length > 0
        ? renderSelectableList(entries, overlay.index, innerWidth, Math.max(1, maxRows - 5), theme)
        : [emptyNotice(innerWidth, theme)]),
    );
  } else {
    content.push(emptyNotice(innerWidth, theme));
  }

  return modalFrame(TUI_LABELS.overlays.projects, content, innerWidth + 4, theme, TUI_LABELS.overlays.projectsHint);
}

function buildSessionsModal(
  overlay: Extract<OverlayState, { kind: "sessions" }>,
  chat: ChatState,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
  incognito: boolean,
): string[] {
  const scopeLabel = (scope: "project" | "all") =>
    overlay.scope === scope
      ? renderBadge(scope, theme.accent, theme)
      : style(` ${scope} `, { fg: theme.fgMuted, depth: theme.depth });
  const input = renderInputLine(overlay.query, overlay.query.length, innerWidth, theme, { focused: true });
  const content: string[] = [`${scopeLabel("project")} ${scopeLabel("all")}`, input, ""];

  if (overlay.searchResults) {
    content.push(
      ...(overlay.searchResults.length > 0
        ? renderSelectableList(
            overlay.searchResults.map((hit) => ({
              primary: formatIncognito(hit.title, incognito),
              secondary: formatIncognito(hit.subtitle, incognito),
            })),
            overlay.index,
            innerWidth,
            Math.max(1, maxRows - 4),
            theme,
          )
        : [emptyNotice(innerWidth, theme)]),
    );
  } else {
    const q = overlay.query.trim().toLowerCase();
    const list = chat.sessions.filter((session) => {
      if (overlay.scope === "project" && chat.project && session.projectId !== chat.project.id) return false;
      if (!q) return true;
      return (session.title ?? "").toLowerCase().includes(q) || (session.preview ?? "").toLowerCase().includes(q);
    });
    content.push(
      ...(list.length > 0
        ? renderSelectableList(
            list.map((session) => ({
              primary: formatIncognito(session.title ?? TUI_LABELS.sidebar.untitled, incognito),
              secondary: formatIncognito(session.preview ?? session.model ?? session.source, incognito),
              badge: session.active ? TUI_LABELS.running : session.source,
              badgeColor: session.active ? theme.cyan : theme.fgMuted,
              active: session.sessionId === chat.sessionId,
            })),
            overlay.index,
            innerWidth,
            Math.max(1, maxRows - 4),
            theme,
          )
        : [emptyNotice(innerWidth, theme)]),
    );
  }

  return modalFrame(TUI_LABELS.overlays.sessions, content, innerWidth + 4, theme, TUI_LABELS.overlays.sessionsHint);
}

function buildModelModal(
  overlay: Extract<OverlayState, { kind: "model" }>,
  chat: ChatState,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  const provider = chat.providerSettings?.providers.find((entry) => entry.id === chat.providerId);
  const models = provider ? pickableModels(provider, chat.model) : [];
  const q = overlay.query.trim().toLowerCase();
  const items = [
    {
      primary: "default",
      secondary: provider ? `${provider.name} default` : "CLI default",
      active: chat.model === null,
      checked: chat.model === null,
    },
    ...models
      .filter((model) => !q || model.id.toLowerCase().includes(q) || model.label.toLowerCase().includes(q))
      .map((model) => ({
        primary: model.label,
        secondary: `${model.id}${model.favorite ? " ★" : ""}`,
        badge: model.efforts.length > 0 ? model.efforts.join("/") : undefined,
        active: model.id === chat.model,
        checked: model.id === chat.model,
      })),
  ];
  const input = renderInputLine(overlay.query, overlay.query.length, innerWidth, theme, { focused: true });
  return modalFrame(
    TUI_LABELS.overlays.model,
    [input, "", ...renderSelectableList(items, overlay.index, innerWidth, Math.max(1, maxRows - 3), theme)],
    innerWidth + 4,
    theme,
    TUI_LABELS.overlays.searchHint,
  );
}

function buildProviderModal(
  overlay: Extract<OverlayState, { kind: "provider" }>,
  chat: ChatState,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  const providers = enabledProviders(chat.providerSettings ?? undefined);
  const source = providers.length > 0 ? providers : chat.providerSettings?.providers ?? [];
  const items = source.map((provider) => ({
    primary: provider.name,
    secondary: `${provider.agent}${provider.message ? ` — ${provider.message}` : ""}`,
    badge: provider.state,
    badgeColor: provider.state === "ready" ? theme.green : theme.yellow,
    active: provider.id === chat.providerId,
    checked: provider.id === chat.providerId,
  }));
  return modalFrame(
    TUI_LABELS.overlays.provider,
    items.length > 0 ? renderSelectableList(items, overlay.index, innerWidth, maxRows, theme) : [emptyNotice(innerWidth, theme)],
    innerWidth + 4,
    theme,
    TUI_LABELS.overlays.searchHint,
  );
}

function buildModeModal(
  overlay: Extract<OverlayState, { kind: "mode" }>,
  chat: ChatState,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  const items = AGENT_MODE_CYCLE.map((mode) => ({
    primary: TUI_LABELS.modes[mode],
    secondary: mode,
    active: mode === chat.mode,
    checked: mode === chat.mode,
  }));
  return modalFrame(TUI_LABELS.overlays.mode, renderSelectableList(items, overlay.index, innerWidth, maxRows, theme), innerWidth + 4, theme, TUI_LABELS.overlays.searchHint);
}

function buildEffortModal(
  overlay: Extract<OverlayState, { kind: "effort" }>,
  chat: ChatState,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  const provider = chat.providerSettings?.providers.find((entry) => entry.id === chat.providerId);
  const efforts = providerEfforts(provider, chat.model);
  const items = [
    { primary: "default", secondary: "Model default", active: chat.effort === null, checked: chat.effort === null },
    ...efforts.map((effort) => ({ primary: effort, secondary: effort, active: effort === chat.effort, checked: effort === chat.effort })),
  ];
  return modalFrame(TUI_LABELS.overlays.effort, renderSelectableList(items, overlay.index, innerWidth, maxRows, theme), innerWidth + 4, theme, TUI_LABELS.overlays.searchHint);
}

function buildAccountModal(
  overlay: Extract<OverlayState, { kind: "account" }>,
  chat: ChatState,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  const accounts = chat.claudeAccounts?.accounts ?? [];
  const items = accounts.map((acct) => ({
    primary: acct.id,
    secondary: [acct.subscriptionType ?? "", acct.primary ? "primary" : "", acct.loggedIn ? "signed in" : "signed out"].filter(Boolean).join(" · "),
    badge: acct.kind,
    active: acct.id === chat.accountId,
    checked: acct.id === chat.accountId,
  }));
  return modalFrame(
    TUI_LABELS.overlays.account,
    items.length > 0 ? renderSelectableList(items, overlay.index, innerWidth, maxRows, theme) : [emptyNotice(innerWidth, theme)],
    innerWidth + 4,
    theme,
    TUI_LABELS.overlays.searchHint,
  );
}

function buildThemeModal(
  overlay: Extract<OverlayState, { kind: "theme" }>,
  themeList: readonly ThemeListEntry[],
  activeThemeId: string,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  const items = themeList.map((entry) => ({
    primary: entry.name,
    secondary: entry.id,
    badge: entry.mode,
    badgeColor: entry.mode === "light" ? theme.yellow : theme.blue,
    active: entry.id === activeThemeId,
    checked: entry.id === activeThemeId,
  }));
  return modalFrame(
    TUI_LABELS.overlays.theme,
    items.length > 0 ? renderSelectableList(items, overlay.index, innerWidth, maxRows, theme) : [emptyNotice(innerWidth, theme)],
    innerWidth + 4,
    theme,
    TUI_LABELS.overlays.themeHint,
  );
}

function formatSettingValue(item: SettingItem): string {
  if (item.kind === "secret") return item.value ? TUI_LABELS.redacted : "";
  return item.value;
}

function buildSettingsModal(
  overlay: Extract<OverlayState, { kind: "settings" }>,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  const tabs = SETTING_SECTIONS.map((section) => {
    const label = TUI_LABELS.sections[section];
    return section === overlay.section
      ? renderBadge(label, theme.accent, theme)
      : style(label, { fg: theme.fgMuted, depth: theme.depth });
  }).join(" ");
  const items = overlay.items.filter((item) => item.section === overlay.section);
  const list = items.length > 0
    ? renderSelectableList(
        items.map((item) => {
          const scope = item.remote ? TUI_LABELS.overlays.remoteBadge : TUI_LABELS.overlays.localBadge;
          const badge = item.readOnly ? TUI_LABELS.overlays.readOnly : scope;
          return {
            primary: `${item.label}: ${formatSettingValue(item)}`,
            secondary: item.description,
            badge,
            badgeColor: item.readOnly ? theme.fgMuted : item.remote ? theme.cyan : theme.green,
          };
        }),
        overlay.index,
        innerWidth,
        Math.max(1, maxRows - (overlay.editingKey ? 6 : 3)),
        theme,
      )
    : [emptyNotice(innerWidth, theme)];

  const content: string[] = [truncate(tabs, innerWidth), "", ...list];
  if (overlay.editingKey) {
    const activeItem = items.find((item) => item.key === overlay.editingKey);
    content.push(
      "",
      style(`${activeItem?.label ?? overlay.editingKey} (${TUI_LABELS.overlays.editingHint})`, { fg: theme.yellow, depth: theme.depth }),
      renderInputLine(overlay.editValue, overlay.editCursor, innerWidth, theme, {
        focused: true,
        mask: activeItem?.kind === "secret",
      }),
    );
  }
  return modalFrame(TUI_LABELS.overlays.settings, content, innerWidth + 4, theme, TUI_LABELS.overlays.settingsHint);
}

function buildBrainModal(
  overlay: Extract<OverlayState, { kind: "brain" }>,
  chat: ChatState,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  const items = chat.brainContexts.filter((ctx) => !overlay.projectOnly || ctx.projectId === chat.project?.id);
  const content: string[] = [];
  if (overlay.creating) {
    content.push(
      style(TUI_LABELS.overlays.brainTitlePrompt, { fg: theme.yellow, depth: theme.depth }),
      renderInputLine(overlay.title, overlay.title.length, innerWidth, theme, { focused: true }),
      "",
    );
  }
  content.push(
    ...(items.length > 0
      ? renderSelectableList(
          items.map((ctx) => {
            const attached = chat.selectedBrainIds.includes(ctx.id);
            return {
              primary: ctx.title,
              secondary: ctx.summary || ctx.state,
              badge: ctx.state,
              badgeColor: ctx.state === "ready" ? theme.green : ctx.state === "failed" ? theme.red : theme.yellow,
              checked: attached,
              active: attached,
            };
          }),
          overlay.index,
          innerWidth,
          Math.max(1, maxRows - (overlay.creating ? 4 : 1)),
          theme,
        )
      : [emptyNotice(innerWidth, theme)]),
  );
  return modalFrame(TUI_LABELS.overlays.brain, content, innerWidth + 4, theme, TUI_LABELS.overlays.brainHint);
}

function buildCommitModal(
  overlay: Extract<OverlayState, { kind: "commit" }>,
  chat: ChatState,
  innerWidth: number,
  theme: TuiTheme,
): string[] {
  const count = chat.git?.files.length ?? 0;
  const content = [
    style(`${count} changed file${count === 1 ? "" : "s"}`, { fg: theme.yellow, depth: theme.depth }),
    "",
    renderInputLine(overlay.message, overlay.cursor, innerWidth, theme, {
      focused: true,
      placeholder: TUI_LABELS.overlays.commitPlaceholder,
    }),
  ];
  return modalFrame(TUI_LABELS.overlays.commit, content, innerWidth + 4, theme, TUI_LABELS.overlays.commitHint);
}

function buildForkModal(
  overlay: Extract<OverlayState, { kind: "fork" }>,
  chat: ChatState,
  innerWidth: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  const info = canForkActiveChat(chat);
  if (!info.allowed) {
    return modalFrame(
      TUI_LABELS.overlays.fork,
      [style(TUI_LABELS.status.nothingToFork, { fg: theme.fgMuted, depth: theme.depth })],
      innerWidth + 4,
      theme,
      TUI_LABELS.overlays.confirmHint,
    );
  }
  const items: Array<{ primary: string; secondary: string }> = [];
  if (info.lastRunId) items.push({ primary: "Fork from last turn", secondary: info.lastRunId });
  if (chat.sessionId) items.push({ primary: "Fork whole session", secondary: chat.sessionId });
  return modalFrame(
    TUI_LABELS.overlays.fork,
    renderSelectableList(items, overlay.index, innerWidth, maxRows, theme),
    innerWidth + 4,
    theme,
    TUI_LABELS.overlays.searchHint,
  );
}

function buildPairModal(
  overlay: Extract<OverlayState, { kind: "pair" }>,
  innerWidth: number,
  theme: TuiTheme,
): string[] {
  const content = overlay.error
    ? [style(overlay.error, { fg: theme.red, depth: theme.depth })]
    : overlay.link
      ? [style(truncate(overlay.link, innerWidth), { fg: theme.cyan, bold: true, depth: theme.depth })]
      : [style(TUI_LABELS.connecting, { fg: theme.fgMuted, depth: theme.depth })];
  return modalFrame(TUI_LABELS.overlays.pair, content, innerWidth + 4, theme, TUI_LABELS.overlays.pairHint);
}

function buildHelpModal(innerWidth: number, maxRows: number, theme: TuiTheme): string[] {
  const keyCol = Math.min(28, Math.floor(innerWidth * 0.45));
  const lines = TUI_LABELS.helpLines.slice(0, maxRows).map(([key, desc]) => {
    if (!desc) return style(key, { fg: theme.accent, bold: true, depth: theme.depth });
    return `${style(padEnd(truncate(key, keyCol), keyCol), { fg: theme.cyan, depth: theme.depth })} ${style(truncate(desc, Math.max(8, innerWidth - keyCol - 1)), { fg: theme.fgMuted, depth: theme.depth })}`;
  });
  return modalFrame(TUI_LABELS.overlays.help, lines, innerWidth + 4, theme);
}

function buildConfirmModal(
  overlay: Extract<OverlayState, { kind: "confirm" }>,
  innerWidth: number,
  theme: TuiTheme,
): string[] {
  const content = [
    style(truncate(overlay.detail, innerWidth), { fg: theme.fg, depth: theme.depth }),
  ];
  return modalFrame(overlay.title, content, innerWidth + 4, theme, TUI_LABELS.overlays.confirmHint);
}

export function renderActiveOverlay(
  baseLines: readonly string[],
  overlay: OverlayState,
  chat: ChatState,
  themeList: readonly ThemeListEntry[],
  activeThemeId: string,
  ctx: RenderContext,
): string[] {
  if (overlay.kind === "none") return [...baseLines];
  const modalWidth = Math.min(LAYOUT.modalMaxWidth, Math.max(LAYOUT.minWidth - 4, ctx.width - 4));
  const innerWidth = Math.max(12, modalWidth - 4);
  const maxRows = Math.max(4, Math.min(LAYOUT.modalMaxHeight, ctx.height - 4) - 5);
  const { theme, incognito } = ctx;

  let modalLines: string[];
  switch (overlay.kind) {
    case "palette":
      modalLines = buildPaletteModal(overlay, innerWidth, maxRows, theme);
      break;
    case "projects":
      modalLines = buildProjectsModal(overlay, chat, innerWidth, maxRows, theme, incognito);
      break;
    case "sessions":
      modalLines = buildSessionsModal(overlay, chat, innerWidth, maxRows, theme, incognito);
      break;
    case "model":
      modalLines = buildModelModal(overlay, chat, innerWidth, maxRows, theme);
      break;
    case "provider":
      modalLines = buildProviderModal(overlay, chat, innerWidth, maxRows, theme);
      break;
    case "mode":
      modalLines = buildModeModal(overlay, chat, innerWidth, maxRows, theme);
      break;
    case "effort":
      modalLines = buildEffortModal(overlay, chat, innerWidth, maxRows, theme);
      break;
    case "account":
      modalLines = buildAccountModal(overlay, chat, innerWidth, maxRows, theme);
      break;
    case "theme":
      modalLines = buildThemeModal(overlay, themeList, activeThemeId, innerWidth, maxRows, theme);
      break;
    case "settings":
      modalLines = buildSettingsModal(overlay, innerWidth, maxRows, theme);
      break;
    case "brain":
      modalLines = buildBrainModal(overlay, chat, innerWidth, maxRows, theme);
      break;
    case "commit":
      modalLines = buildCommitModal(overlay, chat, innerWidth, theme);
      break;
    case "fork":
      modalLines = buildForkModal(overlay, chat, innerWidth, maxRows, theme);
      break;
    case "pair":
      modalLines = buildPairModal(overlay, innerWidth, theme);
      break;
    case "help":
      modalLines = buildHelpModal(innerWidth, maxRows + 2, theme);
      break;
    case "confirm":
      modalLines = buildConfirmModal(overlay, innerWidth, theme);
      break;
  }

  return renderOverlay([...baseLines], modalLines, ctx.width, ctx.height, theme);
}
