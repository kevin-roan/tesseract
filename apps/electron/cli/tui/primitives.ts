import { mix } from "@tesseract/protocol/themes";
import { bg, padEnd, sliceColumns, stripAnsi, style, truncate, visibleWidth } from "./ansi";
import { ANSI, GLYPHS } from "./constants";
import type { ColorDepth, TuiTheme } from "./types";

const RESET_RE = /\x1b\[(?:0)?m/g;
const SCROLLBAR_THUMB = "┃";

export function clampScroll(offset: number, total: number, viewport: number): number {
  const max = Math.max(0, total - Math.max(0, viewport));
  return Math.min(max, Math.max(0, Math.floor(offset)));
}

export function scrollPercentLabel(offset: number, total: number, viewport: number): string {
  if (viewport <= 0 || total <= viewport) return "All";
  const clamped = clampScroll(offset, total, viewport);
  const max = total - viewport;
  if (clamped <= 0) return "Top";
  if (clamped >= max) return "Bot";
  const pct = Math.min(99, Math.max(1, Math.round((clamped / max) * 100)));
  return `${String(pct).padStart(2, "0")}%`;
}

export function fillLine(content: string, width: number, bgHex: string, depth: ColorDepth): string {
  if (width <= 0) return "";
  const fitted = padEnd(visibleWidth(content) > width ? truncate(content, width, "") : content, width);
  if (depth === "none" || !bgHex) return fitted;
  const bgSeq = bg(bgHex, depth);
  if (!bgSeq) return fitted;
  return `${bgSeq}${fitted.replace(RESET_RE, `${ANSI.reset}${bgSeq}`)}${ANSI.reset}`;
}

export function renderBadge(
  label: string,
  colorHex: string,
  theme: TuiTheme,
  opts?: { bg?: string; bold?: boolean },
): string {
  const pillBg = opts?.bg ?? mix(theme.bg, colorHex, theme.mode === "dark" ? 0.2 : 0.14);
  return style(` ${label} `, {
    fg: colorHex,
    bg: pillBg,
    bold: opts?.bold ?? true,
    depth: theme.depth,
  });
}

export function renderBox(
  lines: readonly string[],
  width: number,
  theme: TuiTheme,
  opts?: { title?: string; rightTitle?: string; borderColor?: string; bg?: string; paddingX?: number },
): string[] {
  const borderColor = opts?.borderColor ?? theme.border;
  const bgHex = opts?.bg ?? theme.surface;
  const padX = Math.max(0, opts?.paddingX ?? 1);
  if (width < 4) {
    return lines.map((line) => fillLine(line, Math.max(0, width), bgHex, theme.depth));
  }

  const innerWidth = width - 2;
  const contentWidth = Math.max(0, innerWidth - padX * 2);
  const padStr = " ".repeat(padX);
  const bgSeq = theme.depth === "none" ? "" : bg(bgHex, theme.depth);
  const bStyle = (ch: string): string => style(ch, { fg: borderColor, bg: bgHex, depth: theme.depth });

  let leftTitle = opts?.title ? ` ${opts.title} ` : "";
  let rightTitle = opts?.rightTitle ? ` ${opts.rightTitle} ` : "";
  if (leftTitle && visibleWidth(leftTitle) > innerWidth - 1) {
    leftTitle = truncate(leftTitle, Math.max(0, innerWidth - 1));
  }
  const remainingForRight = Math.max(0, innerWidth - visibleWidth(leftTitle) - (leftTitle ? 1 : 0));
  if (rightTitle && visibleWidth(rightTitle) > remainingForRight) {
    rightTitle = remainingForRight >= 2 ? truncate(rightTitle, remainingForRight) : "";
  }

  const used = visibleWidth(leftTitle) + visibleWidth(rightTitle) + (leftTitle ? 1 : 0) + (rightTitle ? 1 : 0);
  const middleFill = Math.max(0, innerWidth - used);
  const topSegments = [
    bStyle(GLYPHS.topLeft),
    leftTitle ? bStyle(GLYPHS.horizontal) + style(leftTitle, { fg: theme.fg, bg: bgHex, bold: true, depth: theme.depth }) : "",
    bStyle(GLYPHS.horizontal.repeat(middleFill)),
    rightTitle
      ? style(rightTitle, { fg: theme.fgMuted, bg: bgHex, depth: theme.depth }) + bStyle(GLYPHS.horizontal)
      : "",
    bStyle(GLYPHS.topRight),
  ];

  const out: string[] = [topSegments.join("")];
  for (const raw of lines) {
    const fitted = padEnd(visibleWidth(raw) > contentWidth ? truncate(raw, contentWidth, "") : raw, contentWidth);
    const innerRaw = `${padStr}${fitted}${padStr}`;
    const innerStyled =
      theme.depth === "none" || !bgSeq
        ? innerRaw
        : `${bgSeq}${innerRaw.replace(RESET_RE, `${ANSI.reset}${bgSeq}`)}${ANSI.reset}`;
    out.push(`${bStyle(GLYPHS.vertical)}${innerStyled}${bStyle(GLYPHS.vertical)}`);
  }
  out.push(bStyle(`${GLYPHS.bottomLeft}${GLYPHS.horizontal.repeat(innerWidth)}${GLYPHS.bottomRight}`));
  return out;
}

export function renderStatusline(
  left: readonly string[],
  right: readonly string[],
  width: number,
  theme: TuiTheme,
  bgHex?: string,
): string {
  if (width <= 0) return "";
  const leftText = left.filter((part) => part.length > 0).join("  ");
  const rightText = right.filter((part) => part.length > 0).join("  ");
  let l = leftText;
  let r = rightText;
  const minGap = l && r ? 1 : 0;

  if (visibleWidth(r) > width) {
    r = truncate(r, width);
    l = "";
  } else if (visibleWidth(l) + minGap + visibleWidth(r) > width) {
    const maxLeft = Math.max(0, width - visibleWidth(r) - minGap);
    l = maxLeft > 0 ? truncate(l, maxLeft) : "";
  }

  const gap = Math.max(0, width - visibleWidth(l) - visibleWidth(r));
  return fillLine(`${l}${" ".repeat(gap)}${r}`, width, bgHex ?? theme.surface, theme.depth);
}

export function renderScrollbar(
  total: number,
  viewport: number,
  offset: number,
  height: number,
  theme: TuiTheme,
): string[] {
  if (height <= 0) return [];
  if (viewport <= 0 || total <= viewport) {
    return Array.from({ length: height }, () => " ");
  }
  const thumbHeight = Math.max(1, Math.min(height, Math.round((viewport / total) * height)));
  const maxOffset = Math.max(1, total - viewport);
  const clamped = clampScroll(offset, total, viewport);
  const thumbStart = Math.round((clamped / maxOffset) * (height - thumbHeight));
  const thumbEnd = thumbStart + thumbHeight;

  const track = style(GLYPHS.vertical, { fg: theme.border, depth: theme.depth });
  const thumb = style(SCROLLBAR_THUMB, { fg: theme.fgDim, depth: theme.depth });
  return Array.from({ length: height }, (_, i) => (i >= thumbStart && i < thumbEnd ? thumb : track));
}

export function renderOverlay(
  base: readonly string[],
  modalLines: readonly string[],
  width: number,
  height: number,
  theme: TuiTheme,
): string[] {
  const safeHeight = Math.max(0, height);
  const safeWidth = Math.max(0, width);
  const dimmedBase = Array.from({ length: safeHeight }, (_, r) => {
    const plain = padEnd(truncate(stripAnsi(base[r] ?? ""), safeWidth, ""), safeWidth);
    return style(plain, { fg: theme.fgDim, bg: theme.bgDim, depth: theme.depth });
  });

  if (modalLines.length === 0 || safeWidth === 0 || safeHeight === 0) return dimmedBase;

  const modalHeight = Math.min(safeHeight, modalLines.length);
  const modalWidth = Math.min(
    safeWidth,
    Math.max(0, ...modalLines.slice(0, modalHeight).map((line) => visibleWidth(line))),
  );
  const top = Math.max(0, Math.floor((safeHeight - modalHeight) / 2));
  const left = Math.max(0, Math.floor((safeWidth - modalWidth) / 2));
  const rightStart = left + modalWidth;
  const rightWidth = Math.max(0, safeWidth - rightStart);

  for (let i = 0; i < modalHeight; i++) {
    const row = top + i;
    const baseRow = dimmedBase[row]!;
    const modalRaw = modalLines[i]!;
    const modalFitted = padEnd(visibleWidth(modalRaw) > modalWidth ? truncate(modalRaw, modalWidth, "") : modalRaw, modalWidth);
    const leftPart = left > 0 ? sliceColumns(baseRow, 0, left) : "";
    const rightPart = rightWidth > 0 ? sliceColumns(baseRow, rightStart, rightWidth) : "";
    dimmedBase[row] = `${leftPart}${modalFitted}${rightPart}`;
  }
  return dimmedBase;
}

export function renderInputLine(
  text: string,
  cursor: number,
  width: number,
  theme: TuiTheme,
  opts?: { placeholder?: string; prefix?: string; focused?: boolean; mask?: boolean; bg?: string },
): string {
  const bgHex = opts?.bg ?? theme.surface;
  if (width <= 0) return "";
  const prefix = opts?.prefix ?? "";
  const focused = opts?.focused ?? true;
  const prefixWidth = visibleWidth(prefix);
  const avail = Math.max(1, width - prefixWidth);
  const chars = [...(opts?.mask ? "•".repeat([...text].length) : text)];

  if (chars.length === 0 && opts?.placeholder) {
    const phChars = [...opts.placeholder];
    let rendered = "";
    if (focused) {
      const first = phChars[0] ?? " ";
      const rest = phChars.slice(1).join("");
      rendered =
        style(first, { fg: theme.bg, bg: theme.accent, depth: theme.depth }) +
        style(truncate(rest, Math.max(0, avail - visibleWidth(first)), ""), { fg: theme.fgDim, depth: theme.depth });
    } else {
      rendered = style(truncate(opts.placeholder, avail), { fg: theme.fgDim, depth: theme.depth });
    }
    return fillLine(`${prefix}${rendered}`, width, bgHex, theme.depth);
  }

  const clampedCursor = Math.max(0, Math.min(chars.length, cursor));
  let start = 0;
  const widthOfSlice = (from: number, to: number): number =>
    visibleWidth(chars.slice(from, to).join(""));

  while (start < clampedCursor && widthOfSlice(start, clampedCursor) >= avail) {
    start += 1;
  }

  let end = start;
  while (end < chars.length && widthOfSlice(start, end + 1) <= avail) {
    end += 1;
  }
  if (focused && clampedCursor === chars.length && widthOfSlice(start, end) >= avail && start < clampedCursor) {
    start += 1;
  }

  const before = chars.slice(start, clampedCursor).join("");
  const atCursor = clampedCursor < chars.length ? chars[clampedCursor]! : " ";
  const after = clampedCursor < end ? chars.slice(clampedCursor + 1, end).join("") : "";

  const body = focused
    ? style(before, { fg: theme.fg, depth: theme.depth }) +
      style(atCursor, { fg: theme.bg, bg: theme.accent, inverse: theme.depth === "none", depth: theme.depth }) +
      style(after, { fg: theme.fg, depth: theme.depth })
    : style(chars.slice(start, end).join(""), { fg: theme.fg, depth: theme.depth });

  return fillLine(`${prefix}${body}`, width, bgHex, theme.depth);
}

export function renderSelectableList(
  items: readonly {
    primary: string;
    secondary?: string;
    badge?: string;
    badgeColor?: string;
    active?: boolean;
    checked?: boolean;
  }[],
  selectedIndex: number,
  width: number,
  maxRows: number,
  theme: TuiTheme,
): string[] {
  if (items.length === 0 || maxRows <= 0 || width <= 0) return [];
  const visibleRows = Math.min(maxRows, items.length);
  const clampedSelected = Math.max(0, Math.min(items.length - 1, selectedIndex));
  const half = Math.floor(visibleRows / 2);
  const start = clampScroll(clampedSelected - half, items.length, visibleRows);

  const out: string[] = [];
  for (let i = start; i < start + visibleRows; i++) {
    const item = items[i]!;
    const selected = i === clampedSelected;
    const indicator = selected ? style(GLYPHS.active, { fg: theme.accent, depth: theme.depth }) : " ";
    const check =
      item.checked === undefined
        ? ""
        : ` ${style(item.checked ? GLYPHS.checked : GLYPHS.unchecked, {
            fg: item.checked ? theme.green : theme.fgDim,
            depth: theme.depth,
          })}`;
    const badge = item.badge
      ? ` ${renderBadge(item.badge, item.badgeColor ?? theme.accent, theme)}`
      : "";
    const leftPrefix = `${indicator}${check} `;
    const badgeWidth = visibleWidth(badge);
    const textAvail = Math.max(0, width - visibleWidth(leftPrefix) - badgeWidth);

    const primaryRaw = item.primary;
    const secondaryRaw = item.secondary ? `  ${item.secondary}` : "";
    const primaryFitted = truncate(primaryRaw, textAvail);
    const remForSecondary = Math.max(0, textAvail - visibleWidth(primaryFitted));
    const secondaryFitted =
      secondaryRaw && remForSecondary > 3 ? truncate(secondaryRaw, remForSecondary) : "";

    const primaryStyled = style(primaryFitted, {
      fg: item.active ? theme.accent : theme.fg,
      bold: selected || Boolean(item.active),
      depth: theme.depth,
    });
    const secondaryStyled = secondaryFitted
      ? style(secondaryFitted, { fg: theme.fgMuted, depth: theme.depth })
      : "";

    const rowLeft = `${leftPrefix}${primaryStyled}${secondaryStyled}`;
    const gap = Math.max(0, width - visibleWidth(rowLeft) - badgeWidth);
    const line = `${rowLeft}${" ".repeat(gap)}${badge}`;
    out.push(
      selected
        ? fillLine(line, width, theme.elevated, theme.depth)
        : padEnd(visibleWidth(line) > width ? truncate(line, width, "") : line, width),
    );
  }
  return out;
}
