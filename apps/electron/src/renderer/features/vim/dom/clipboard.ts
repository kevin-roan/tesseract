import { VIM_CLIPBOARD_TIMEOUT_MS } from "../constants";
import type { VimRegister } from "../types";

async function readText(): Promise<string | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(resolve, VIM_CLIPBOARD_TIMEOUT_MS, null));
  const text = await Promise.race([navigator.clipboard.readText().catch(() => null), timeout]);
  return text === null ? null : text.replace(/\r\n?/g, "\n");
}

/** Keeps the unnamed register and the system clipboard together: whichever changed last wins. */
export class VimClipboard {
  private seen: string | null = null;
  private work: Promise<unknown> = Promise.resolve();

  get available(): boolean {
    return typeof navigator.clipboard?.readText === "function";
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.work.then(task);
    this.work = next.catch(() => undefined);
    return next;
  }

  write(text: string): void {
    if (!this.available) return;
    void this.enqueue(async () => {
      this.seen = text;
      await navigator.clipboard.writeText(text).catch(() => undefined);
    });
  }

  /** A delete fills the register only, so what the clipboard holds now is older than it. */
  outdate(): void {
    if (!this.available) return;
    void this.enqueue(async () => {
      this.seen = (await readText()) ?? this.seen;
    });
  }

  /** The clipboard as a register when something else was copied since, or null. */
  changed(): Promise<VimRegister | null> {
    return this.enqueue(async () => {
      const text = await readText();
      if (!text || text === this.seen) return null;
      this.seen = text;
      return text.endsWith("\n") ? { text: text.slice(0, -1), linewise: true } : { text, linewise: false };
    });
  }
}
