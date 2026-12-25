import { bg, padEnd, style, truncate, visibleWidth, wrapText } from "./ansi";
import { ANSI, GLYPHS } from "./constants";
import type { TuiTheme } from "./types";

interface InlineOpts {
  fg?: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
}

type Alignment = "left" | "center" | "right";

const FENCE_RE = /^(\s*)(`{3,}|~{3,})([^`]*)$/;
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const HR_RE = /^\s*(?:-\s*){3,}$|^\s*(?:\*\s*){3,}$|^\s*(?:_\s*){3,}$/;
const BLOCKQUOTE_RE = /^(\s*(?:>\s*)+)(.*)$/;
const TASK_LIST_RE = /^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/;
const BULLET_LIST_RE = /^(\s*)[-*+]\s+(.*)$/;
const ORDERED_LIST_RE = /^(\s*)(\d+[.)])\s+(.*)$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[a-zA-Z0-9]/.test(ch);
}

function findClosingDelimiter(text: string, from: number, delim: string): number {
  let i = from;
  while (i < text.length) {
    if (text[i] === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (text[i] === "`") {
      let tickLen = 1;
      while (text[i + tickLen] === "`") tickLen += 1;
      const closeIdx = text.indexOf("`".repeat(tickLen), i + tickLen);
      i = closeIdx === -1 ? i + tickLen : closeIdx + tickLen;
      continue;
    }
    if (text.startsWith(delim, i)) {
      const before = text[i - 1];
      const after = text[i + delim.length];
      if (delim.startsWith("_") && isWordChar(before) && isWordChar(after)) {
        i += 1;
        continue;
      }
      if (i > from) return i;
    }
    i += 1;
  }
  return -1;
}

function applyInline(text: string, theme: TuiTheme, opts: InlineOpts): string {
  return style(text, {
    fg: opts.fg,
    bold: opts.bold,
    italic: opts.italic,
    strike: opts.strike,
    depth: theme.depth,
  });
}

function renderInline(text: string, theme: TuiTheme, opts: InlineOpts = {}): string {
  let out = "";
  let buf = "";
  let i = 0;

  const flush = (): void => {
    if (!buf) return;
    out += applyInline(buf, theme, opts);
    buf = "";
  };

  while (i < text.length) {
    const ch = text[i]!;

    if (ch === "\\" && i + 1 < text.length && /[\\`*_{}[\]()#+\-.!~|>]/.test(text[i + 1]!)) {
      buf += text[i + 1]!;
      i += 2;
      continue;
    }

    if (ch === "`") {
      let tickLen = 1;
      while (text[i + tickLen] === "`") tickLen += 1;
      const fence = "`".repeat(tickLen);
      const closeIdx = text.indexOf(fence, i + tickLen);
      if (closeIdx !== -1) {
        flush();
        const code = text.slice(i + tickLen, closeIdx);
        out += style(code, { fg: theme.cyan, bg: theme.surface, depth: theme.depth });
        i = closeIdx + tickLen;
        continue;
      }
    }

    if (ch === "[") {
      const closeBracket = text.indexOf("]", i + 1);
      if (closeBracket !== -1 && text[closeBracket + 1] === "(") {
        const closeParen = text.indexOf(")", closeBracket + 2);
        if (closeParen !== -1) {
          flush();
          const label = text.slice(i + 1, closeBracket);
          const url = text.slice(closeBracket + 2, closeParen).trim();
          out += style(label, { fg: theme.blue, underline: true, bold: opts.bold, italic: opts.italic, depth: theme.depth });
          if (url && url !== label) {
            out += style(` (${url})`, { fg: theme.fgDim, depth: theme.depth });
          }
          i = closeParen + 1;
          continue;
        }
      }
    }

    if (text.startsWith("~~", i)) {
      const closeIdx = findClosingDelimiter(text, i + 2, "~~");
      if (closeIdx !== -1) {
        flush();
        out += renderInline(text.slice(i + 2, closeIdx), theme, { ...opts, strike: true });
        i = closeIdx + 2;
        continue;
      }
    }

    if (text.startsWith("***", i) || text.startsWith("___", i)) {
      const delim = text.slice(i, i + 3);
      const allowOpen = delim === "***" || !isWordChar(text[i - 1]);
      if (allowOpen) {
        const closeIdx = findClosingDelimiter(text, i + 3, delim);
        if (closeIdx !== -1) {
          flush();
          out += renderInline(text.slice(i + 3, closeIdx), theme, { ...opts, bold: true, italic: true });
          i = closeIdx + 3;
          continue;
        }
      }
    }

    if (text.startsWith("**", i) || text.startsWith("__", i)) {
      const delim = text.slice(i, i + 2);
      const allowOpen = delim === "**" || !isWordChar(text[i - 1]);
      if (allowOpen) {
        const closeIdx = findClosingDelimiter(text, i + 2, delim);
        if (closeIdx !== -1) {
          flush();
          out += renderInline(text.slice(i + 2, closeIdx), theme, { ...opts, bold: true });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    if (ch === "*" || ch === "_") {
      const allowOpen = ch === "*" || !isWordChar(text[i - 1]);
      if (allowOpen && text[i + 1] !== " ") {
        const closeIdx = findClosingDelimiter(text, i + 1, ch);
        if (closeIdx !== -1) {
          flush();
          out += renderInline(text.slice(i + 1, closeIdx), theme, { ...opts, italic: true });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    buf += ch;
    i += 1;
  }

  flush();
  return out;
}

function renderCodeBlock(codeLines: readonly string[], lang: string, width: number, theme: TuiTheme): string[] {
  const out: string[] = [];
  if (width < 6) {
    const bgSeq = bg(theme.surface, theme.depth);
    for (const raw of codeLines) {
      for (const wrapped of wrapText(raw, width)) {
        const line = padEnd(wrapped, width);
        out.push(theme.depth === "none" ? line : `${bgSeq}${line}${ANSI.reset}`);
      }
    }
    return out;
  }

  const innerWidth = width - 4;
  const labelText = lang.trim() ? ` ${lang.trim()} ` : "";
  const labelWidth = visibleWidth(labelText);
  const topFill = Math.max(0, width - 2 - (labelText ? 1 + labelWidth : 0));
  const topHeader = labelText
    ? style(`${GLYPHS.topLeft}${GLYPHS.horizontal}`, { fg: theme.border, depth: theme.depth }) +
      style(truncate(labelText, Math.max(0, width - 4)), { fg: theme.cyan, bold: true, depth: theme.depth }) +
      style(`${GLYPHS.horizontal.repeat(topFill)}${GLYPHS.topRight}`, { fg: theme.border, depth: theme.depth })
    : style(`${GLYPHS.topLeft}${GLYPHS.horizontal.repeat(width - 2)}${GLYPHS.topRight}`, {
        fg: theme.border,
        depth: theme.depth,
      });
  out.push(topHeader);

  const bodyLines = codeLines.length > 0 ? codeLines : [""];
  for (const raw of bodyLines) {
    const wrapped = raw === "" ? [""] : wrapText(raw, innerWidth);
    for (const part of wrapped) {
      const cell = ` ${padEnd(truncate(part, innerWidth, ""), innerWidth)} `;
      const styledCell = style(cell, { fg: theme.fg, bg: theme.surface, depth: theme.depth });
      out.push(
        style(GLYPHS.vertical, { fg: theme.border, depth: theme.depth }) +
          styledCell +
          style(GLYPHS.vertical, { fg: theme.border, depth: theme.depth }),
      );
    }
  }

  out.push(
    style(`${GLYPHS.bottomLeft}${GLYPHS.horizontal.repeat(width - 2)}${GLYPHS.bottomRight}`, {
      fg: theme.border,
      depth: theme.depth,
    }),
  );
  return out;
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!;
    if (ch === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i += 1;
      continue;
    }
    if (ch === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function parseTableAlignments(sepLine: string, colCount: number): Alignment[] {
  const parts = splitTableRow(sepLine);
  const aligns: Alignment[] = [];
  for (let i = 0; i < colCount; i++) {
    const p = (parts[i] ?? "").trim();
    const left = p.startsWith(":");
    const right = p.endsWith(":");
    aligns.push(left && right ? "center" : right ? "right" : "left");
  }
  return aligns;
}

function alignCell(text: string, colWidth: number, align: Alignment): string {
  const fitted = truncate(text, colWidth);
  const w = visibleWidth(fitted);
  const gap = Math.max(0, colWidth - w);
  if (align === "right") return " ".repeat(gap) + fitted;
  if (align === "center") {
    const left = Math.floor(gap / 2);
    return " ".repeat(left) + fitted + " ".repeat(gap - left);
  }
  return fitted + " ".repeat(gap);
}

function renderTable(rows: readonly string[], width: number, theme: TuiTheme): string[] {
  const headerRaw = splitTableRow(rows[0]!);
  const bodyRaw = rows.slice(2).map(splitTableRow);
  const colCount = Math.max(headerRaw.length, ...bodyRaw.map((r) => r.length));
  if (colCount === 0) return [];
  const aligns = parseTableAlignments(rows[1]!, colCount);

  const headerCells = Array.from({ length: colCount }, (_, i) => renderInline(headerRaw[i] ?? "", theme, { fg: theme.fg, bold: true }));
  const bodyCells = bodyRaw.map((r) => Array.from({ length: colCount }, (_, i) => renderInline(r[i] ?? "", theme, { fg: theme.fg })));

  const colWidths = Array.from({ length: colCount }, (_, c) =>
    Math.max(1, visibleWidth(headerCells[c]!), ...bodyCells.map((r) => visibleWidth(r[c]!))),
  );

  const sepOverhead = (colCount - 1) * 3;
  const maxContent = Math.max(colCount, width - sepOverhead);
  let totalContent = colWidths.reduce((sum, w) => sum + w, 0);
  while (totalContent > maxContent) {
    let widest = 0;
    for (let i = 1; i < colWidths.length; i++) {
      if (colWidths[i]! > colWidths[widest]!) widest = i;
    }
    if (colWidths[widest]! <= 1) break;
    colWidths[widest] = colWidths[widest]! - 1;
    totalContent -= 1;
  }

  const sep = style(` ${GLYPHS.vertical} `, { fg: theme.border, depth: theme.depth });
  const renderRow = (cells: readonly string[]): string =>
    cells.map((cell, i) => alignCell(cell, colWidths[i]!, aligns[i]!)).join(sep);

  const out: string[] = [renderRow(headerCells)];
  const divider = colWidths.map((w) => GLYPHS.horizontal.repeat(w)).join(`${GLYPHS.horizontal}┼${GLYPHS.horizontal}`);
  out.push(style(truncate(divider, width, ""), { fg: theme.border, depth: theme.depth }));
  for (const row of bodyCells) {
    out.push(renderRow(row));
  }
  return out;
}

function renderWithPrefix(prefix: string, body: string, continuation: string, width: number): string[] {
  const prefixWidth = visibleWidth(prefix);
  const avail = Math.max(1, width - prefixWidth);
  const wrapped = wrapText(body, avail);
  return wrapped.map((line, idx) => (idx === 0 ? prefix + line : continuation + line));
}

export function renderMarkdown(source: string, width: number, theme: TuiTheme): string[] {
  if (!source) return [];
  const safeWidth = Math.max(1, width);
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;

    const fenceMatch = FENCE_RE.exec(line);
    if (fenceMatch) {
      const fence = fenceMatch[2]!;
      const fenceChar = fence[0]!;
      const fenceLen = fence.length;
      const lang = fenceMatch[3] ?? "";
      const codeLines: string[] = [];
      i += 1;
      const closeRe = new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`);
      while (i < lines.length && !closeRe.test(lines[i]!)) {
        codeLines.push(lines[i]!);
        i += 1;
      }
      if (i < lines.length) i += 1;
      out.push(...renderCodeBlock(codeLines, lang, safeWidth, theme));
      continue;
    }

    if (HR_RE.test(line)) {
      out.push(style(GLYPHS.horizontal.repeat(safeWidth), { fg: theme.border, depth: theme.depth }));
      i += 1;
      continue;
    }

    const headingMatch = HEADING_RE.exec(line);
    if (headingMatch) {
      const level = headingMatch[1]!.length;
      const text = headingMatch[2]!.trim();
      const fgColor = level === 1 ? theme.accent : level === 2 ? theme.blue : level === 3 ? theme.cyan : theme.purple;
      const rendered = renderInline(text, theme, { fg: fgColor, bold: true });
      out.push(...wrapText(rendered, safeWidth));
      i += 1;
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1]!)) {
      const tableLines: string[] = [line, lines[i + 1]!];
      i += 2;
      while (i < lines.length && lines[i]!.includes("|") && lines[i]!.trim().length > 0) {
        tableLines.push(lines[i]!);
        i += 1;
      }
      out.push(...renderTable(tableLines, safeWidth, theme));
      continue;
    }

    const quoteMatch = BLOCKQUOTE_RE.exec(line);
    if (quoteMatch) {
      const bar = style(GLYPHS.barLeft, { fg: theme.accent, depth: theme.depth }) + " ";
      const rendered = renderInline(quoteMatch[2]!, theme, { fg: theme.fgMuted, italic: true });
      out.push(...renderWithPrefix(bar, rendered, bar, safeWidth));
      i += 1;
      continue;
    }

    const taskMatch = TASK_LIST_RE.exec(line);
    if (taskMatch) {
      const indent = "  ".repeat(Math.floor(taskMatch[1]!.length / 2));
      const checked = taskMatch[2]!.toLowerCase() === "x";
      const box = style(checked ? GLYPHS.boxChecked : GLYPHS.boxUnchecked, {
        fg: checked ? theme.green : theme.fgDim,
        depth: theme.depth,
      });
      const prefix = `${indent}${box} `;
      const cont = " ".repeat(visibleWidth(prefix));
      const body = renderInline(taskMatch[3]!, theme, { fg: checked ? theme.fgMuted : theme.fg, strike: checked });
      out.push(...renderWithPrefix(prefix, body, cont, safeWidth));
      i += 1;
      continue;
    }

    const bulletMatch = BULLET_LIST_RE.exec(line);
    if (bulletMatch) {
      const indent = "  ".repeat(Math.floor(bulletMatch[1]!.length / 2));
      const bullet = style(GLYPHS.bullet, { fg: theme.accent, depth: theme.depth });
      const prefix = `${indent}${bullet} `;
      const cont = " ".repeat(visibleWidth(prefix));
      out.push(...renderWithPrefix(prefix, renderInline(bulletMatch[2]!, theme, { fg: theme.fg }), cont, safeWidth));
      i += 1;
      continue;
    }

    const orderedMatch = ORDERED_LIST_RE.exec(line);
    if (orderedMatch) {
      const indent = "  ".repeat(Math.floor(orderedMatch[1]!.length / 2));
      const marker = style(orderedMatch[2]!, { fg: theme.accent, depth: theme.depth });
      const prefix = `${indent}${marker} `;
      const cont = " ".repeat(visibleWidth(prefix));
      out.push(...renderWithPrefix(prefix, renderInline(orderedMatch[3]!, theme, { fg: theme.fg }), cont, safeWidth));
      i += 1;
      continue;
    }

    if (line.trim() === "") {
      out.push("");
      i += 1;
      continue;
    }

    out.push(...wrapText(renderInline(line, theme, { fg: theme.fg }), safeWidth));
    i += 1;
  }

  return out;
}
