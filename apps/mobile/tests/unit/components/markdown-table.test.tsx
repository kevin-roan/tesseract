import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import Markdown from "@/components/markdown";
import { columnSize, columnWidths, nodeText } from "@/components/markdown/table-layout";
import { createTextStyles } from "@/theme/typography/scale";

const sum = (widths: number[]) => widths.reduce((total, width) => total + width, 0);

describe("columnWidths", () => {
  it("keeps natural widths when they fit", () => {
    expect(columnWidths([{ min: 40, natural: 60 }, { min: 40, natural: 90 }], 370)).toEqual([60, 90]);
  });

  it("fits long columns in the screen and leaves short ones alone", () => {
    const widths = columnWidths([{ min: 60, natural: 80 }, { min: 80, natural: 900 }, { min: 80, natural: 500 }], 370);
    expect(widths[0]).toBe(80);
    expect(sum(widths)).toBeLessThanOrEqual(370);
    expect(sum(widths)).toBeGreaterThan(365);
  });

  it("never squeezes columns below their words", () => {
    const columns = Array.from({ length: 8 }, () => ({ min: 80, natural: 200 }));
    expect(columnWidths(columns, 370)).toEqual(columns.map(() => 80));
  });

  it("gives an empty or endless cell a sane minimum", () => {
    expect(columnSize([""], 15, 16).natural).toBeGreaterThan(16);
    expect(columnSize(["x".repeat(400)], 15, 16).min).toBeLessThan(160);
  });
});

describe("a markdown table", () => {
  /** A phone's width, doubled like the font scale of the test environment. */
  const WIDTH = 740;
  const table = "| | Mac build | Status |\n|---|---|---|\n| **Channel** | `preview`, which the script writes in because EAS normally does that | Match<br>ok |\n| short |";

  it("draws a cell's runs as one text", async () => {
    await render(<Markdown>{table}</Markdown>);
    const code = screen.getByText("preview");
    expect(nodeText(code.parent?.props.children)).toBe("preview, which the script writes in because EAS normally does that");
    expect(screen.getByText("Channel")).toBeOnTheScreen();
    expect(screen.queryByText(/<br>/)).toBeNull();
  });

  it("fits the width it is given", async () => {
    await render(<Markdown>{table}</Markdown>);
    const frame = screen.getByTestId("markdown-table");
    await fireEvent(frame, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 200 } } });
    const cell = (text: string) => {
      let node = screen.getByText(text).parent;
      while (node && !StyleSheet.flatten(node.props.style)?.width) node = node.parent;
      return StyleSheet.flatten(node?.props.style).width as number;
    };
    const widths = [cell("Channel"), cell("Mac build"), cell("Status")];
    expect(sum(widths)).toBeLessThanOrEqual(WIDTH);
    expect(widths[1]).toBeGreaterThan(widths[0]);
  });
});

describe("text line heights", () => {
  it("never fill whole pixels, so iOS does not cut off the last line", () => {
    const { body } = createTextStyles(402, 874);
    for (let lines = 2; lines <= 60; lines += 1) {
      const pixels = lines * (body.lineHeight ?? 0) * 3;
      expect(Math.ceil(pixels) - pixels).toBeGreaterThan(0.005);
    }
  });
});
