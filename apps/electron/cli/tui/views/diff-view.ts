import { padEnd, padStart, style, truncate, visibleWidth } from "../ansi";
import { GLYPHS, LAYOUT } from "../constants";
import { buildSplitRows, buildUnifiedRows, fileStatusGlyph } from "../diff-parse";
import { currentDiffFile, effectiveDiffLayout } from "../hooks/use-diff";
import { TUI_LABELS } from "../labels";
import { clampScroll, fillLine, renderBadge, renderScrollbar, renderStatusline, scrollPercentLabel } from "../primitives";
import type { DiffFile, DiffFileStatus, DiffLayout, DiffLine, DiffSpan, DiffState, RenderContext, TuiTheme } from "../types";

function statusColor(status: DiffFileStatus, theme: TuiTheme): string {
  switch (status) {
    case "added":
    case "untracked":
      return theme.green;
    case "deleted":
      return theme.red;
    case "renamed":
      return theme.cyan;
    case "binary":
      return theme.purple;
    default:
      return theme.yellow;
  }
}

function expandTabs(text: string): string {
  return text.replace(/\t/g, "  ");
}

function maxLineNumber(file: DiffFile): number {
  let max = 1;
  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      if (line.oldLine !== null && line.oldLine > max) max = line.oldLine;
      if (line.newLine !== null && line.newLine > max) max = line.newLine;
    }
  }
  return max;
}

function lineGutterWidth(file: DiffFile): number {
  return Math.max(3, Math.min(6, String(maxLineNumber(file)).length));
}

function countReviewedVisible(state: DiffState): number {
  let count = 0;
  for (const file of state.files) {
    if (state.reviewed.has(file.path)) count++;
  }
  return count;
}

function basename(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx === -1 ? path : path.slice(idx + 1);
}

function centerLine(text: string, width: number, bgHex: string, theme: TuiTheme): string {
  if (width <= 0) return "";
  const clipped = truncate(text, width);
  const padLeft = Math.max(0, Math.floor((width - visibleWidth(clipped)) / 2));
  return fillLine(" ".repeat(padLeft) + clipped, width, bgHex, theme.depth);
}

function renderCodeWithSpans(
  line: DiffLine,
  maxCodeWidth: number,
  baseBg: string,
  wordBg: string,
  fgHex: string,
  theme: TuiTheme,
  useSpans: boolean,
): string {
  if (maxCodeWidth <= 0) return "";
  const spans: DiffSpan[] =
    useSpans && line.spans && line.spans.length > 0 ? line.spans : [{ text: line.text, changed: false }];
  let out = "";
  let used = 0;
  for (const span of spans) {
    if (used >= maxCodeWidth) break;
    const expanded = expandTabs(span.text);
    const remaining = maxCodeWidth - used;
    const chunk = visibleWidth(expanded) > remaining ? truncate(expanded, remaining, "") : expanded;
    const chunkWidth = visibleWidth(chunk);
    if (chunkWidth === 0) continue;
    out += style(chunk, {
      fg: fgHex,
      bg: span.changed ? wordBg : baseBg,
      bold: span.changed && theme.depth !== "none",
      depth: theme.depth,
    });
    used += chunkWidth;
  }
  if (used < maxCodeWidth) {
    out += style(" ".repeat(maxCodeWidth - used), { bg: baseBg, depth: theme.depth });
  }
  return out;
}

function renderLineTone(line: DiffLine, theme: TuiTheme): { baseBg: string; wordBg: string; fgHex: string; numFg: string; sign: string } {
  if (line.kind === "add") {
    return { baseBg: theme.diffAddBg, wordBg: theme.diffAddWordBg, fgHex: theme.fg, numFg: theme.green, sign: "+" };
  }
  if (line.kind === "del") {
    return { baseBg: theme.diffDelBg, wordBg: theme.diffDelWordBg, fgHex: theme.fg, numFg: theme.red, sign: "-" };
  }
  if (line.kind === "meta") {
    return { baseBg: theme.bgDim, wordBg: theme.bgDim, fgHex: theme.fgDim, numFg: theme.fgDim, sign: " " };
  }
  return { baseBg: theme.canvas, wordBg: theme.canvas, fgHex: theme.fg, numFg: theme.fgDim, sign: " " };
}

function renderSplitCell(
  line: DiffLine | null,
  side: "left" | "right",
  width: number,
  gutterWidth: number,
  theme: TuiTheme,
): string {
  if (width <= 0) return "";
  if (!line) {
    return style(" ".repeat(width), { bg: theme.bgDim, depth: theme.depth });
  }
  const tone = renderLineTone(line, theme);
  const lineNo = side === "left" ? line.oldLine : line.newLine;
  const numText = lineNo === null ? " ".repeat(gutterWidth) : padStart(String(lineNo), gutterWidth);
  const showPrefix = width >= gutterWidth + 4;
  const prefix = showPrefix ? ` ${tone.sign} ` : " ";
  const prefixWidth = visibleWidth(prefix);
  const codeWidth = Math.max(0, width - gutterWidth - prefixWidth);
  const numCell = style(numText, { fg: tone.numFg, bg: tone.baseBg, dim: line.kind === "context", depth: theme.depth });
  const signCell = style(prefix, {
    fg: line.kind === "add" ? theme.green : line.kind === "del" ? theme.red : theme.fgDim,
    bg: tone.baseBg,
    depth: theme.depth,
  });
  const codeCell = renderCodeWithSpans(
    line,
    codeWidth,
    tone.baseBg,
    tone.wordBg,
    tone.fgHex,
    theme,
    line.kind === "add" || line.kind === "del",
  );
  return numCell + signCell + codeCell;
}

function renderHunkBar(hunkHeader: string, width: number, theme: TuiTheme): string {
  const clipped = truncate(hunkHeader, Math.max(0, width - 1));
  return fillLine(
    style(` ${clipped}`, { fg: theme.cyan, bg: theme.diffHunkBg, dim: false, depth: theme.depth }),
    width,
    theme.diffHunkBg,
    theme.depth,
  );
}

function renderHeader(
  state: DiffState,
  projectName: string,
  layout: DiffLayout,
  width: number,
  theme: TuiTheme,
): string {
  const depth = theme.depth;
  const stats = state.stats;
  const fileLabel = `${stats.files} ${stats.files === 1 ? "file" : "files"}`;
  const rightParts = [
    style(fileLabel, { fg: theme.fgMuted, bg: theme.surface, depth }),
    style(`+${stats.additions}`, { fg: theme.green, bg: theme.surface, bold: true, depth }),
    style(`-${stats.deletions}`, { fg: theme.red, bg: theme.surface, bold: true, depth }),
  ];
  if (state.truncated && width >= 64) {
    rightParts.push(renderBadge("trunc", theme.orange, theme));
  }
  const right = rightParts.join(style(" ", { bg: theme.surface, depth }));
  const rightWidth = visibleWidth(right);

  const sourceLabel = state.source === "run" ? TUI_LABELS.diff.sourceRun : TUI_LABELS.diff.sourceWorking;
  const layoutLabel = layout === "split" ? TUI_LABELS.diff.layoutSplit : TUI_LABELS.diff.layoutUnified;

  let left =
    style(`${GLYPHS.brand} ${TUI_LABELS.diff.title}`, { fg: theme.accent, bg: theme.surface, bold: true, depth }) +
    style(` ${GLYPHS.bullet} `, { fg: theme.fgDim, bg: theme.surface, depth });

  const branchParts: string[] = [];
  if (state.branch) {
    let branchText = state.branch;
    const aheadBehind: string[] = [];
    if (state.ahead > 0) aheadBehind.push(style(`${GLYPHS.up}${state.ahead}`, { fg: theme.green, bg: theme.surface, depth }));
    if (state.behind > 0) aheadBehind.push(style(`${GLYPHS.down}${state.behind}`, { fg: theme.orange, bg: theme.surface, depth }));
    if (aheadBehind.length > 0) {
      branchParts.push(
        style(`(${branchText} `, { fg: theme.fgMuted, bg: theme.surface, depth }) +
          aheadBehind.join(style(" ", { bg: theme.surface, depth })) +
          style(")", { fg: theme.fgMuted, bg: theme.surface, depth }),
      );
    } else {
      branchParts.push(style(`(${branchText})`, { fg: theme.fgMuted, bg: theme.surface, depth }));
    }
  }

  const badges =
    style(" ", { bg: theme.surface, depth }) +
    renderBadge(sourceLabel, theme.blue, theme) +
    style(" ", { bg: theme.surface, depth }) +
    renderBadge(layoutLabel, theme.purple, theme);

  const leftBudget = Math.max(0, width - rightWidth - 2);
  const baseLeftWidth = visibleWidth(left);
  const badgesWidth = width >= 72 ? visibleWidth(badges) : 0;
  const projectBudget = Math.max(0, leftBudget - baseLeftWidth - badgesWidth);
  const branchText = width >= 60 ? branchParts.join("") : "";
  const branchWidth = visibleWidth(branchText);

  if (projectBudget > 0) {
    const useBranch = branchWidth > 0 && visibleWidth(projectName) + 1 + branchWidth <= projectBudget;
    const projText = truncate(projectName, useBranch ? projectBudget - branchWidth - 1 : projectBudget);
    left += style(projText, { fg: theme.fg, bg: theme.surface, bold: true, depth });
    if (useBranch) {
      left += style(" ", { bg: theme.surface, depth }) + branchText;
    }
  }
  if (badgesWidth > 0 && visibleWidth(left) + badgesWidth <= leftBudget) {
    left += badges;
  }

  const safeLeft = visibleWidth(left) > leftBudget ? truncate(left, leftBudget) : left;
  const gap = Math.max(1, width - visibleWidth(safeLeft) - rightWidth);
  if (visibleWidth(safeLeft) + rightWidth + 1 > width) {
    return fillLine(truncate(safeLeft + " " + right, width), width, theme.surface, depth);
  }
  return fillLine(safeLeft + style(" ".repeat(gap), { bg: theme.surface, depth }) + right, width, theme.surface, depth);
}

function renderFilesSidebar(state: DiffState, width: number, height: number, theme: TuiTheme): string[] {
  const depth = theme.depth;
  const lines: string[] = [];
  if (height <= 0) return lines;

  const headingText = `${TUI_LABELS.diff.filesHeading} (${state.files.length})`;
  const headingColor = state.focus === "files" ? theme.accent : theme.fgMuted;
  lines.push(
    fillLine(
      style(` ${truncate(headingText, Math.max(0, width - 2))}`, { fg: headingColor, bg: theme.surface, bold: state.focus === "files", depth }),
      width,
      theme.surface,
      depth,
    ),
  );

  const listHeight = height - 1;
  const scroll = clampScroll(state.fileScroll, state.files.length, listHeight);
  for (let i = 0; i < listHeight; i++) {
    const idx = scroll + i;
    const file = state.files[idx];
    if (!file) {
      lines.push(fillLine("", width, theme.bgDim, depth));
      continue;
    }
    const active = idx === state.selectedIndex;
    const rowBg = active ? theme.elevated : theme.bgDim;
    const reviewed = state.reviewed.has(file.path);
    const marker = style(active ? GLYPHS.active : " ", { fg: theme.accent, bg: rowBg, bold: active, depth });
    const check = style(reviewed ? GLYPHS.checked : " ", { fg: theme.green, bg: rowBg, depth });
    const glyph = style(fileStatusGlyph(file.status), { fg: statusColor(file.status, theme), bg: rowBg, bold: true, depth });

    const counts =
      file.binary && file.additions === 0 && file.deletions === 0
        ? ""
        : [
            file.additions > 0 ? style(`+${file.additions}`, { fg: theme.green, bg: rowBg, depth }) : "",
            file.deletions > 0 ? style(`-${file.deletions}`, { fg: theme.red, bg: rowBg, depth }) : "",
          ]
            .filter(Boolean)
            .join(style(" ", { bg: rowBg, depth }));
    const countsWidth = visibleWidth(counts);
    const prefix = `${marker}${check} ${glyph} `;
    const prefixWidth = visibleWidth(prefix);
    const pathBudget = Math.max(1, width - prefixWidth - (countsWidth > 0 ? countsWidth + 1 : 0));
    const displayName = visibleWidth(file.path) <= pathBudget ? file.path : basename(file.path);
    const clippedName = padEnd(truncate(displayName, pathBudget), pathBudget);
    const nameStyled = style(clippedName, {
      fg: active ? theme.fg : reviewed ? theme.fgMuted : theme.fg,
      bg: rowBg,
      bold: active,
      dim: reviewed && !active,
      depth,
    });
    const row = countsWidth > 0 ? `${prefix}${nameStyled} ${counts}` : `${prefix}${nameStyled}`;
    lines.push(fillLine(row, width, rowBg, depth));
  }

  return lines;
}

function renderFileHeader(file: DiffFile, state: DiffState, width: number, theme: TuiTheme): string {
  const depth = theme.depth;
  const bgHex = theme.elevated;
  const reviewed = state.reviewed.has(file.path);
  const rightParts: string[] = [];
  if (file.additions > 0 || file.deletions > 0) {
    rightParts.push(style(`+${file.additions}`, { fg: theme.green, bg: bgHex, bold: true, depth }));
    rightParts.push(style(`-${file.deletions}`, { fg: theme.red, bg: bgHex, bold: true, depth }));
  }
  if (reviewed) rightParts.push(renderBadge(TUI_LABELS.diff.reviewed, theme.green, theme));
  const right = rightParts.join(style(" ", { bg: bgHex, depth }));
  const rightWidth = visibleWidth(right);

  const glyph = style(` ${fileStatusGlyph(file.status)} `, { fg: statusColor(file.status, theme), bg: bgHex, bold: true, depth });
  const rawPath = file.oldPath ? `${file.oldPath} → ${file.path}` : file.path;
  const pathBudget = Math.max(0, width - visibleWidth(glyph) - rightWidth - (rightWidth > 0 ? 2 : 1));
  const pathStyled = style(truncate(rawPath, pathBudget), { fg: theme.fg, bg: bgHex, bold: true, depth });
  const left = glyph + pathStyled;
  if (rightWidth === 0) return fillLine(left, width, bgHex, depth);
  const gap = Math.max(1, width - visibleWidth(left) - rightWidth);
  return fillLine(left + style(" ".repeat(gap), { bg: bgHex, depth }) + right, width, bgHex, depth);
}

function renderPatchBody(
  file: DiffFile,
  layout: DiffLayout,
  scrollInput: number,
  width: number,
  height: number,
  theme: TuiTheme,
): { lines: string[]; totalRows: number; scroll: number } {
  const depth = theme.depth;
  if (height <= 0) return { lines: [], totalRows: 0, scroll: 0 };

  if (file.binary || file.status === "binary") {
    const lines: string[] = [];
    const mid = Math.floor(height / 2);
    for (let i = 0; i < height; i++) {
      lines.push(
        i === mid
          ? centerLine(style(TUI_LABELS.diff.binary, { fg: theme.purple, bg: theme.canvas, depth }), width, theme.canvas, theme)
          : fillLine("", width, theme.canvas, depth),
      );
    }
    return { lines, totalRows: 0, scroll: 0 };
  }

  if (file.hunks.length === 0) {
    const lines: string[] = [];
    const mid = Math.floor(height / 2);
    for (let i = 0; i < height; i++) {
      lines.push(
        i === mid
          ? centerLine(style(TUI_LABELS.diff.empty, { fg: theme.fgMuted, bg: theme.canvas, depth }), width, theme.canvas, theme)
          : fillLine("", width, theme.canvas, depth),
      );
    }
    return { lines, totalRows: 0, scroll: 0 };
  }

  const gutterWidth = lineGutterWidth(file);
  const lines: string[] = [];

  if (layout === "split") {
    const rows = buildSplitRows(file);
    const scroll = clampScroll(scrollInput, rows.length, height);
    const leftWidth = Math.floor((width - 1) / 2);
    const rightWidth = Math.max(0, width - 1 - leftWidth);
    const divider = style(GLYPHS.vertical, { fg: theme.border, bg: theme.canvas, depth });

    for (let i = 0; i < height; i++) {
      const row = rows[scroll + i];
      if (!row) {
        lines.push(fillLine("", width, theme.canvas, depth));
        continue;
      }
      if (row.hunkHeader !== undefined) {
        lines.push(renderHunkBar(row.hunkHeader, width, theme));
        continue;
      }
      const leftCell = renderSplitCell(row.left, "left", leftWidth, gutterWidth, theme);
      const rightCell = renderSplitCell(row.right, "right", rightWidth, gutterWidth, theme);
      lines.push(leftCell + divider + rightCell);
    }
    return { lines, totalRows: rows.length, scroll };
  }

  const rows = buildUnifiedRows(file);
  const scroll = clampScroll(scrollInput, rows.length, height);
  const sep = ` ${GLYPHS.vertical} `;

  for (let i = 0; i < height; i++) {
    const row = rows[scroll + i];
    if (!row) {
      lines.push(fillLine("", width, theme.canvas, depth));
      continue;
    }
    if (row.hunkHeader !== undefined) {
      lines.push(renderHunkBar(row.hunkHeader, width, theme));
      continue;
    }
    const line = row.line!;
    const tone = renderLineTone(line, theme);
    const oldText = line.oldLine === null ? " ".repeat(gutterWidth) : padStart(String(line.oldLine), gutterWidth);
    const newText = line.newLine === null ? " ".repeat(gutterWidth) : padStart(String(line.newLine), gutterWidth);
    const gutter = style(`${oldText} ${newText}`, { fg: tone.numFg, bg: tone.baseBg, dim: line.kind === "context", depth });
    const divider = style(sep, { fg: theme.border, bg: tone.baseBg, depth });
    const sign = style(`${tone.sign} `, {
      fg: line.kind === "add" ? theme.green : line.kind === "del" ? theme.red : theme.fgDim,
      bg: tone.baseBg,
      bold: line.kind === "add" || line.kind === "del",
      depth,
    });
    const codeWidth = Math.max(0, width - gutterWidth * 2 - 1 - visibleWidth(sep) - 2);
    const code = renderCodeWithSpans(
      line,
      codeWidth,
      tone.baseBg,
      tone.wordBg,
      tone.fgHex,
      theme,
      line.kind === "add" || line.kind === "del",
    );
    lines.push(gutter + divider + sign + code);
  }
  return { lines, totalRows: rows.length, scroll };
}

function renderCenteredState(message: string, colorHex: string, width: number, height: number, theme: TuiTheme): string[] {
  const lines: string[] = [];
  const mid = Math.floor(height / 2);
  for (let i = 0; i < height; i++) {
    lines.push(
      i === mid
        ? centerLine(style(message, { fg: colorHex, bg: theme.canvas, depth: theme.depth }), width, theme.canvas, theme)
        : fillLine("", width, theme.canvas, theme.depth),
    );
  }
  return lines;
}

export function renderDiffView(state: DiffState, projectName: string, ctx: RenderContext): string[] {
  const { width, height, theme, tick } = ctx;
  if (height <= 0) return [];
  const depth = theme.depth;

  const showSidebar = state.showFiles && width >= LAYOUT.diffSidebarBreakpoint;
  const sidebarWidth = showSidebar ? Math.min(LAYOUT.diffSidebarWidth, Math.floor(width / 3)) : 0;
  const dividerWidth = showSidebar ? 1 : 0;
  const patchWidth = Math.max(1, width - sidebarWidth - dividerWidth);
  const scrollbarWidth = patchWidth > 12 ? 1 : 0;
  const patchContentWidth = Math.max(1, patchWidth - scrollbarWidth);
  const layout = effectiveDiffLayout(state.layout, patchContentWidth);

  const header = renderHeader(state, projectName, layout, width, theme);
  if (height === 1) return [header];

  const bodyHeight = Math.max(0, height - 2);
  let totalRows = 0;
  let effectiveScroll = 0;
  const patchBodyHeight = Math.max(0, bodyHeight - 1);

  const sidebarLines = showSidebar ? renderFilesSidebar(state, sidebarWidth, bodyHeight, theme) : [];
  const patchLines: string[] = [];

  if (bodyHeight > 0) {
    if (state.loading) {
      const spinner = GLYPHS.spinner[tick % GLYPHS.spinner.length];
      patchLines.push(...renderCenteredState(`${spinner} ${TUI_LABELS.diff.loading}`, theme.accent, patchWidth, bodyHeight, theme));
    } else if (state.error) {
      patchLines.push(...renderCenteredState(state.error, theme.red, patchWidth, bodyHeight, theme));
    } else if (state.files.length === 0) {
      patchLines.push(...renderCenteredState(TUI_LABELS.diff.empty, theme.fgMuted, patchWidth, bodyHeight, theme));
    } else {
      const file = currentDiffFile(state);
      if (!file) {
        patchLines.push(...renderCenteredState(TUI_LABELS.diff.noFileSelected, theme.fgMuted, patchWidth, bodyHeight, theme));
      } else {
        const fileHeader = renderFileHeader(file, state, patchWidth, theme);
        patchLines.push(fileHeader);
        const body = renderPatchBody(file, layout, state.patchScroll, patchContentWidth, patchBodyHeight, theme);
        totalRows = body.totalRows;
        effectiveScroll = body.scroll;
        const bar = scrollbarWidth === 1 ? renderScrollbar(totalRows, patchBodyHeight, effectiveScroll, patchBodyHeight, theme) : [];
        for (let i = 0; i < patchBodyHeight; i++) {
          const line = body.lines[i] ?? fillLine("", patchContentWidth, theme.canvas, depth);
          patchLines.push(scrollbarWidth === 1 ? line + (bar[i] ?? " ") : line);
        }
      }
    }
  }

  const bodyLines: string[] = [];
  const sidebarBorderColor = state.focus === "files" ? theme.accent : theme.border;
  const borderGlyph = style(GLYPHS.vertical, { fg: sidebarBorderColor, bg: theme.canvas, depth });
  for (let i = 0; i < bodyHeight; i++) {
    const patchLine = patchLines[i] ?? fillLine("", patchWidth, theme.canvas, depth);
    if (showSidebar) {
      bodyLines.push((sidebarLines[i] ?? fillLine("", sidebarWidth, theme.bgDim, depth)) + borderGlyph + patchLine);
    } else {
      bodyLines.push(patchLine);
    }
  }

  const reviewedCount = countReviewedVisible(state);
  const pct = scrollPercentLabel(effectiveScroll, totalRows, Math.max(1, patchBodyHeight));
  const hintsText = width >= 100 ? TUI_LABELS.diff.hints : TUI_LABELS.diff.hintsNarrow;
  const rightParts = state.files.length > 0 && width >= 52
    ? [
        style(`${reviewedCount}/${state.files.length} rev`, { fg: reviewedCount === state.files.length ? theme.green : theme.fgMuted, depth }),
        style(pct, { fg: theme.fg, bold: true, depth }),
      ]
    : [style(pct, { fg: theme.fg, bold: true, depth })];
  const statusLine = renderStatusline(
    [style(hintsText, { fg: theme.fgMuted, depth })],
    rightParts,
    width,
    theme,
  );

  return [header, ...bodyLines, statusLine];
}
