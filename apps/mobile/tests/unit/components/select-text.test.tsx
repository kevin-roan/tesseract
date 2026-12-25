import { Platform } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Markdown from "@/components/markdown";
import { markdownToPlainText } from "@/components/markdown/plain-text";
import SelectTextHost, { openSelectText, useSelectTextStore } from "@/components/ui/select-text-sheet";
import { SELECT_TEXT_COPY } from "@/components/ui/select-text-sheet/copy";
import SelectableText from "@/components/ui/selectable-text";
import { useToastStore } from "@/components/ui/toast/store";

import { __reset as resetClipboard, setStringAsync } from "../../mocks/expo-clipboard";

beforeEach(() => {
  resetClipboard();
  useSelectTextStore.getState().dismiss();
  useToastStore.getState().dismiss();
});

describe("markdownToPlainText", () => {
  it("strips inline formatting and keeps URLs and commands readable", () => {
    const source = [
      "Metro answered with `packager-status:running`.",
      "",
      "**Connect the dev build to:** `http://100.64.0.1:8081`",
      "",
      "- **Phone:** same tailnet, *connected*.",
      "- See [docs](https://example.com) and `tailscale serve --bg 8081`.",
    ].join("\n");

    expect(markdownToPlainText(source)).toBe(
      [
        "Metro answered with packager-status:running.",
        "",
        "Connect the dev build to: http://100.64.0.1:8081",
        "",
        "• Phone: same tailnet, connected.",
        "• See docs and tailscale serve --bg 8081.",
      ].join("\n"),
    );
  });

  it("keeps fenced code block contents untouched", () => {
    const source = "Run:\n\n```sh\n# keep *stars* and _underscores_\ntailscale serve --bg 8081\n```";
    expect(markdownToPlainText(source)).toBe("Run:\n\n# keep *stars* and _underscores_\ntailscale serve --bg 8081");
  });

  it("formats headings, blockquotes, ordered lists and tables", () => {
    const source = "# Plan\n\n> Note\n\n1. First\n2. Second\n\n| A | B |\n|---|---|\n| 1 | `2` |";
    expect(markdownToPlainText(source)).toBe("Plan\n\nNote\n\n1. First\n2. Second\n\nA | B\n1 | 2");
  });

  it("keeps inline code characters literal", () => {
    expect(markdownToPlainText("Use `a_b_c` and `**bold**`")).toBe("Use a_b_c and **bold**");
  });
});

describe("<SelectableText />", () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: originalOS, configurable: true });
  });

  it("uses a read-only multiline TextInput on iOS so selection handles work", async () => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    await render(<SelectableText testID="selectable">http://100.64.0.1:8081</SelectableText>);
    const node = screen.getByTestId("selectable");
    expect(node.props.editable).toBe(false);
    expect(node.props.multiline).toBe(true);
    expect(node.props.scrollEnabled).toBe(false);
    expect(node.props.value).toBe("http://100.64.0.1:8081");
  });

  it("uses a selectable Text on Android", async () => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    await render(<SelectableText testID="selectable">http://100.64.0.1:8081</SelectableText>);
    const node = screen.getByTestId("selectable");
    expect(node.props.selectable).toBe(true);
    expect(node.props.children).toBe("http://100.64.0.1:8081");
  });
});

describe("<SelectTextHost />", () => {
  it("copies plain text or raw markdown and shows a toast", async () => {
    await render(<SelectTextHost />);
    await act(() => {
      openSelectText({ text: "http://100.64.0.1:8081", rawText: "`http://100.64.0.1:8081`" });
    });

    await waitFor(() => expect(screen.getByTestId("select-text-sheet")).toBeOnTheScreen());
    expect(screen.getByTestId("select-text-copy-markdown")).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId("select-text-copy-all"));
    await waitFor(() => expect(setStringAsync).toHaveBeenCalledWith("http://100.64.0.1:8081"));
    expect(useToastStore.getState().toast?.message).toBe(SELECT_TEXT_COPY.copied);
    expect(useSelectTextStore.getState().request).toBeNull();

    await act(() => {
      openSelectText({ text: "plain", rawText: "`plain`" });
    });
    await waitFor(() => expect(screen.getByTestId("select-text-copy-markdown")).toBeOnTheScreen());
    await fireEvent.press(screen.getByTestId("select-text-copy-markdown"));
    await waitFor(() => expect(setStringAsync).toHaveBeenCalledWith("`plain`"));
    expect(useToastStore.getState().toast?.message).toBe(SELECT_TEXT_COPY.copiedMarkdown);
  });

  it("hides the markdown button when the source matches the plain text", async () => {
    await render(<SelectTextHost />);
    await act(() => {
      openSelectText({ text: "hello", rawText: "hello" });
    });

    await waitFor(() => expect(screen.getByTestId("select-text-copy-all")).toBeOnTheScreen());
    expect(screen.queryByTestId("select-text-copy-markdown")).toBeNull();
  });
});

describe("<Markdown /> long-press", () => {
  it("opens the text selector with plain text and markdown source", async () => {
    const source = "Connect to `http://100.64.0.1:8081`";
    await render(<Markdown testID="md">{source}</Markdown>);
    await fireEvent(screen.getByTestId("md"), "longPress");
    expect(useSelectTextStore.getState().request).toEqual({
      text: "Connect to http://100.64.0.1:8081",
      rawText: source,
    });
  });

  it("does not open when copyable is false", async () => {
    await render(
      <Markdown copyable={false} testID="md">
        No copy
      </Markdown>,
    );
    await fireEvent(screen.getByTestId("md"), "longPress");
    expect(useSelectTextStore.getState().request).toBeNull();
  });
});
