import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Composer } from "../../components/Composer";
import { DialogShell } from "../../components/DialogShell";
import { SearchField } from "../../components/SearchField";
import { VimController } from "./controller";

let controller: VimController;
let clipboard: string;

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });

function setClipboard() {
  clipboard = "";
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { readText: async () => clipboard, writeText: async (text: string) => { clipboard = text; } },
  });
}

/** Presses a key and types it when nothing prevented it, as the browser would. */
function press(field: HTMLInputElement | HTMLTextAreaElement, key: string, init: KeyboardEventInit = {}) {
  const passed = fireEvent.keyDown(field, { key, ...init });
  if (!passed || key.length !== 1 || init.ctrlKey) return passed;
  const { selectionStart, selectionEnd, value } = field;
  const caret = selectionStart! + 1;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!;
  setter.call(field, value.slice(0, selectionStart!) + key + value.slice(selectionEnd!));
  field.setSelectionRange(caret, caret);
  fireEvent.input(field);
  field.setSelectionRange(caret, caret);
  return passed;
}

const type = (field: HTMLInputElement | HTMLTextAreaElement, keys: string) => Array.from(keys).forEach((key) => press(field, key));
const selected = (field: HTMLInputElement | HTMLTextAreaElement) => [field.selectionStart, field.selectionEnd];

function Area({ initial = "", onChange }: { initial?: string; onChange?: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <textarea
        aria-label="area"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          onChange?.(event.target.value);
        }}
      />
      <button onClick={() => setValue("")}>clear</button>
    </>
  );
}

function focused(name = "area"): HTMLTextAreaElement {
  const field = screen.getByRole<HTMLTextAreaElement>("textbox", { name });
  act(() => field.focus());
  return field;
}

beforeEach(() => {
  setClipboard();
  controller = new VimController("jk");
});
afterEach(() => controller.dispose());

describe("VimController", () => {
  it("starts in insert mode and draws a block cursor in normal mode", () => {
    render(<Area initial="hello" />);
    const field = focused();
    expect(field.dataset.vimMode).toBe("insert");
    field.setSelectionRange(5, 5);
    expect(press(field, "Escape")).toBe(false);
    expect(field.dataset.vimMode).toBe("normal");
    expect(selected(field)).toEqual([4, 5]);
    type(field, "0");
    expect(selected(field)).toEqual([0, 1]);
  });

  it("sends edits through onChange and types nothing in normal mode", () => {
    const onChange = vi.fn();
    render(<Area initial="foo bar" onChange={onChange} />);
    const field = focused();
    press(field, "Escape");
    type(field, "0dwzq");
    expect(onChange.mock.calls).toEqual([["bar"]]);
    expect(field.value).toBe("bar");
    type(field, "ihey ");
    press(field, "Escape");
    expect(field.value).toBe("hey bar");
    type(field, "u");
    expect(field.value).toBe("bar");
  });

  it("leaves insert mode with jk and takes the keys back", () => {
    render(<Area />);
    const field = focused();
    type(field, "aj");
    expect(field.value).toBe("aj");
    type(field, "k");
    expect(field.value).toBe("a");
    expect(field.dataset.vimMode).toBe("normal");
  });

  it("publishes unfinished commands", () => {
    render(<Area initial="a b" />);
    const field = focused();
    press(field, "Escape");
    type(field, "0f");
    expect(field.dataset.vimPending).toBe("f");
    type(field, " ");
    expect(field.dataset.vimPending).toBeUndefined();
    expect(selected(field)).toEqual([1, 2]);
  });

  it("follows the caret after a click and a dragged selection", async () => {
    render(<Area initial="hello world" />);
    const field = focused();
    press(field, "Escape");
    fireEvent.pointerDown(field);
    field.setSelectionRange(6, 6);
    fireEvent.pointerUp(field);
    await settle();
    expect(selected(field)).toEqual([6, 7]);
    fireEvent.pointerDown(field);
    field.setSelectionRange(0, 5);
    fireEvent.pointerUp(field);
    await settle();
    expect(field.dataset.vimMode).toBe("visual");
    type(field, "d");
    expect(field.value).toBe(" world");
  });

  it("starts over when the app replaces the value", () => {
    render(<Area initial="hello" />);
    const field = focused();
    press(field, "Escape");
    type(field, "x");
    fireEvent.click(screen.getByText("clear"));
    act(() => field.focus());
    type(field, "u");
    expect(field.value).toBe("");
    expect(field.dataset.vimMode).toBe("normal");
  });

  it("puts what was copied elsewhere, and the register when it is newer", async () => {
    render(<Area initial="foo bar" />);
    const field = focused();
    press(field, "Escape");
    type(field, "0yiw");
    await settle();
    expect(clipboard).toBe("foo");
    clipboard = "X";
    type(field, "P");
    await settle();
    expect(field.value).toBe("Xfoo bar");
    type(field, "wdwp");
    await settle();
    expect(field.value).toBe("Xfoo bar");
  });

  it("leaves passwords, numbers, email and read-only fields alone", () => {
    render(
      <>
        <input type="password" aria-label="password" />
        <input type="number" aria-label="number" />
        <input type="email" aria-label="email" />
        <input readOnly aria-label="fixed" />
      </>,
    );
    for (const name of ["password", "number", "email", "fixed"]) {
      const field = screen.getByLabelText(name);
      act(() => field.focus());
      expect(field.dataset.vimMode).toBeUndefined();
      expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(true);
    }
  });

  it("drives the list of a single-line field with j and k", () => {
    const onKeyDown = vi.fn();
    render(<input aria-label="palette" onKeyDown={(event) => onKeyDown(event.key)} />);
    const field = screen.getByLabelText<HTMLInputElement>("palette");
    act(() => field.focus());
    press(field, "Escape");
    type(field, "2jk");
    expect(onKeyDown.mock.calls.flat()).toEqual(["ArrowDown", "ArrowDown", "ArrowUp"]);
  });

  it("lets app shortcuts through and removes its marks when turned off", () => {
    render(<Area initial="abc" />);
    const field = focused();
    press(field, "Escape");
    for (const key of ["c", "v", "k", "n"]) expect(press(field, key, { ctrlKey: true })).toBe(true);
    expect(press(field, "Tab")).toBe(true);
    controller.dispose();
    expect(field.dataset.vimMode).toBeUndefined();
    expect(press(field, "x")).toBe(true);
  });

  it("goes down a line on Enter that nobody handles", () => {
    render(<Area initial={"one\n  two"} />);
    const field = focused();
    field.setSelectionRange(0, 0);
    press(field, "Escape");
    expect(press(field, "Enter")).toBe(false);
    expect(field.value).toBe("one\n  two");
    expect(selected(field)).toEqual([6, 7]);
  });
});

describe("Vim mode in components", () => {
  function Chat({ onSubmit }: { onSubmit(text: string): void }) {
    const [value, setValue] = useState("");
    return <Composer value={value} onChange={setValue} onSubmit={onSubmit} placeholder="Reply" sendLabel="Send" slashCommands={[{ command: "/clear", description: "" }]} />;
  }

  it("sends from insert and normal mode and shows the mode", () => {
    const onSubmit = vi.fn();
    render(<Chat onSubmit={onSubmit} />);
    const field = focused("Reply");
    expect(screen.getByText("INSERT")).toBeTruthy();
    type(field, "go");
    press(field, "Enter");
    press(field, "Escape");
    expect(screen.getByText("NORMAL")).toBeTruthy();
    press(field, "Enter");
    expect(onSubmit.mock.calls).toEqual([["go"], ["go"]]);
    type(field, "2d");
    expect(screen.getByText("NORMAL 2d")).toBeTruthy();
  });

  it.each(["Escape", "jk"])("closes the command hints when %s leaves insert mode", (keys) => {
    render(<Chat onSubmit={vi.fn()} />);
    const field = focused("Reply");
    type(field, "/cl");
    expect(field.hasAttribute("aria-activedescendant")).toBe(true);
    if (keys === "Escape") press(field, keys);
    else type(field, keys);
    expect(field.value).toBe("/cl");
    expect(field.dataset.vimMode).toBe("normal");
    expect(field.hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("closes a dialog only on the Escape after insert mode", () => {
    const onClose = vi.fn();
    render(
      <DialogShell title="Title" onClose={onClose}>
        <Area initial="a" />
      </DialogShell>,
    );
    const field = focused();
    press(field, "Escape");
    expect(field.dataset.vimMode).toBe("normal");
    type(field, "d");
    press(field, "Escape");
    expect(onClose).not.toHaveBeenCalled();
    press(field, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("clears a search field only from normal mode", () => {
    const onChange = vi.fn();
    render(<SearchField value="abc" onChange={onChange} />);
    const field = screen.getByRole<HTMLInputElement>("searchbox");
    act(() => field.focus());
    press(field, "Escape");
    expect(onChange).not.toHaveBeenCalled();
    press(field, "Escape");
    expect(onChange).toHaveBeenCalledWith("");
  });
});
