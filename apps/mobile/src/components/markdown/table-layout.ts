import { Children, isValidElement, type ReactNode } from "react";

/** Average glyph width as a share of the font size; on the wide side, so a cell that should fit on one line does. */
const GLYPH_WIDTH = 0.58;
/** A column never gets narrower than this many characters, nor needs more than that for one long word. */
const MIN_CHARS = 6;
const MAX_WORD_CHARS = 14;

export type ColumnSize = { min: number; natural: number };

/** The plain text inside rendered markdown. */
export function nodeText(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number") return String(child);
      return isValidElement<{ children?: ReactNode }>(child) ? nodeText(child.props.children) : "";
    })
    .join("");
}

/** Estimated widths of a column: the least that keeps ordinary words whole, and what its longest line takes. */
export function columnSize(cells: string[], fontSize: number, padding: number): ColumnSize {
  const longest = (parts: string[]) => parts.reduce((most, part) => Math.max(most, part.length), 0);
  const width = (chars: number) => Math.ceil(chars * fontSize * GLYPH_WIDTH + padding);
  const line = Math.max(longest(cells.flatMap((cell) => cell.split("\n"))), 1);
  const word = longest(cells.flatMap((cell) => cell.split(/\s+/)));
  const natural = width(line);
  return { min: Math.min(natural, width(Math.min(Math.max(word, MIN_CHARS), MAX_WORD_CHARS))), natural };
}

/**
 * Column widths that fit `available` when they can: short columns keep their natural width and the long ones share the
 * rest and wrap. Columns stop at their minimum, so a table with many of them is wider than `available` and scrolls.
 */
export function columnWidths(columns: ColumnSize[], available: number): number[] {
  const widths = columns.map(({ min }) => min);
  let room = available - widths.reduce((sum, width) => sum + width, 0);
  let growing = columns.map((_, index) => index).filter((index) => columns[index].natural > widths[index]);
  while (room >= 1 && growing.length > 0) {
    const share = room / growing.length;
    for (const index of growing) {
      const added = Math.min(share, columns[index].natural - widths[index]);
      widths[index] += added;
      room -= added;
    }
    growing = growing.filter((index) => columns[index].natural - widths[index] > 0.5);
  }
  return widths.map(Math.floor);
}
