import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { codeFont } from "../../../shared/fonts";
import { createXtermHost, type TerminalHost, type TerminalHostCallbacks } from "./xterm-host";

const xterm = vi.hoisted(() => ({
  options: {} as Record<string, unknown>,
  open: vi.fn(),
  dispose: vi.fn(),
  reset: vi.fn(),
  fit: vi.fn(),
}));

vi.mock("@xterm/xterm", () => ({
  Terminal: class {
    options = xterm.options;
    unicode = { activeVersion: "" };
    cols = 80;
    rows = 24;
    open = xterm.open;
    dispose = xterm.dispose;
    reset = xterm.reset;
    constructor(options: Record<string, unknown>) {
      Object.assign(this.options, options);
    }
    loadAddon() {}
    refresh() {}
    focus() {}
    onData() {}
    onResize() {}
    onTitleChange() {}
    onSelectionChange() {}
    attachCustomKeyEventHandler() {}
  },
}));
vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    fit = xterm.fit;
  },
}));

const callbacks: TerminalHostCallbacks = {
  onInput: vi.fn(),
  onGrid: vi.fn(),
  onTitle: vi.fn(),
  onSelection: vi.fn(),
  openLink: vi.fn(),
  readClipboard: () => Promise.resolve(""),
  writeClipboard: () => Promise.resolve(),
};

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("terminal host fonts", () => {
  const originalFonts = Object.getOwnPropertyDescriptor(document, "fonts");
  let pending: { font: string; finish: () => void }[];
  let parent: HTMLElement;
  let host: TerminalHost;

  const finish = async (family: string) => {
    pending.filter(({ font }) => font.includes(family)).forEach((load) => load.finish());
    await settle();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    pending = [];
    const load = (font: string) => new Promise<void>((resolve) => pending.push({ font, finish: resolve }));
    Object.defineProperty(document, "fonts", { configurable: true, value: { load } });
    parent = document.createElement("div");
    document.body.append(parent);
    host = createXtermHost("graphite", "geist-mono", callbacks);
    Object.defineProperties(host.element, { clientWidth: { value: 800 }, clientHeight: { value: 400 } });
  });

  afterEach(() => {
    host.dispose();
    parent.remove();
    if (originalFonts) Object.defineProperty(document, "fonts", originalFonts);
    else Reflect.deleteProperty(document, "fonts");
  });

  it("opens once the regular and bold faces of the chosen font are loaded", async () => {
    host.mount(parent);
    expect(pending.map(({ font }) => font)).toEqual(['normal 14px "Geist Mono"', 'bold 14px "Geist Mono"']);
    expect(xterm.open).not.toHaveBeenCalled();
    await finish("Geist Mono");
    expect(xterm.open).toHaveBeenCalledOnce();
    expect(xterm.options.fontFamily).toBe(codeFont("geist-mono").stack);
  });

  it("switches an open terminal after the new font loads, without resetting it", async () => {
    host.mount(parent);
    await finish("Geist Mono");
    xterm.fit.mockClear();
    host.setCodeFont("fira-code");
    await settle();
    expect(xterm.options.fontFamily).toBe(codeFont("geist-mono").stack);
    xterm.fit.mockImplementationOnce(() => expect(xterm.options.fontFamily).toBe(codeFont("fira-code").stack));
    await finish("Fira Code");
    expect(xterm.options.fontFamily).toBe(codeFont("fira-code").stack);
    expect(xterm.fit).toHaveBeenCalledOnce();
    expect(xterm.open).toHaveBeenCalledOnce();
    expect(xterm.reset).not.toHaveBeenCalled();
  });

  it("ignores a stale load that finishes after a newer choice", async () => {
    host.mount(parent);
    await finish("Geist Mono");
    host.setCodeFont("fira-code");
    host.setCodeFont("system");
    await settle();
    expect(xterm.options.fontFamily).toBe(codeFont("system").stack);
    await finish("Fira Code");
    expect(xterm.options.fontFamily).toBe(codeFont("system").stack);
  });

  it("opens with the newest font when it changes while the first one loads", async () => {
    host.mount(parent);
    host.setCodeFont("fira-code");
    await finish("Geist Mono");
    expect(xterm.open).not.toHaveBeenCalled();
    await finish("Fira Code");
    expect(xterm.open).toHaveBeenCalledOnce();
    expect(xterm.options.fontFamily).toBe(codeFont("fira-code").stack);
  });

  it("accepts a font before it is mounted", async () => {
    host.setCodeFont("system");
    await settle();
    expect(xterm.open).not.toHaveBeenCalled();
    host.mount(parent);
    await settle();
    expect(xterm.open).toHaveBeenCalledOnce();
    expect(xterm.options.fontFamily).toBe(codeFont("system").stack);
  });

  it("does nothing when disposed during a load or afterwards", async () => {
    host.mount(parent);
    await finish("Geist Mono");
    host.setCodeFont("fira-code");
    host.dispose();
    await finish("Fira Code");
    host.setCodeFont("system");
    await settle();
    expect(xterm.options.fontFamily).toBe(codeFont("geist-mono").stack);
  });
});

describe("terminal host views", () => {
  let first: HTMLElement;
  let second: HTMLElement;
  let host: TerminalHost;

  beforeEach(() => {
    vi.clearAllMocks();
    first = document.createElement("div");
    second = document.createElement("div");
    document.body.append(first, second);
    host = createXtermHost("graphite", "system", callbacks);
  });

  afterEach(() => {
    host.dispose();
    first.remove();
    second.remove();
  });

  it("stays in the new view when the one it came from unmounts later", () => {
    host.mount(first);
    host.mount(second);
    host.unmount(first);
    expect(host.element.parentElement).toBe(second);
    host.unmount(second);
    expect(host.element.parentElement).toBeNull();
  });

  it("goes back to the earlier view when the newer one unmounts first", () => {
    host.mount(first);
    host.mount(second);
    host.unmount(second);
    expect(host.element.parentElement).toBe(first);
  });
});
