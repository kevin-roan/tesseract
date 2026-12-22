import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { DesktopAuditEntrySchema, parseJsonWith, type DesktopAuditEntry } from "@tesseract/protocol";
import { errorMessage } from "../../core/errors";
import type { Logger } from "../../core/logger";

export type DesktopAuditRecord = Omit<DesktopAuditEntry, "at">;

export type DesktopAuditOptions = {
  now?: () => number;
  /** The log rotates to `<file>.1` past this size. */
  maxFileBytes?: number;
  /** Entries kept in memory for `GET /v1/desktop/audit`. */
  keep?: number;
};

const DEFAULT_MAX_FILE_BYTES = 1024 * 1024;
const DEFAULT_KEEP = 500;

/** Remote desktop audit log: the recent entries in memory, every entry appended as JSONL to `file` (0600, one rotation). */
export class DesktopAudit {
  private readonly recent: DesktopAuditEntry[] = [];
  private readonly now: () => number;
  private readonly maxFileBytes: number;
  private readonly keep: number;
  private fileBytes = 0;

  constructor(
    private readonly file: string | null,
    private readonly logger: Logger,
    options: DesktopAuditOptions = {},
  ) {
    this.now = options.now ?? Date.now;
    this.maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
    this.keep = options.keep ?? DEFAULT_KEEP;
    this.load();
  }

  record(record: DesktopAuditRecord): void {
    const entry: DesktopAuditEntry = { at: new Date(this.now()).toISOString(), ...record };
    this.recent.push(entry);
    if (this.recent.length > this.keep) this.recent.splice(0, this.recent.length - this.keep);
    this.append(`${JSON.stringify(entry)}\n`);
  }

  list(): DesktopAuditEntry[] {
    return [...this.recent];
  }

  private load(): void {
    if (!this.file || !existsSync(this.file)) return;
    try {
      const text = readFileSync(this.file, "utf8");
      this.fileBytes = Buffer.byteLength(text);
      for (const line of text.split("\n").slice(-this.keep - 1)) {
        const parsed = line ? parseJsonWith(DesktopAuditEntrySchema, line) : null;
        if (parsed?.ok) this.recent.push(parsed.value);
      }
    } catch (error) {
      this.logger.warn("could not read the desktop audit log", { error: errorMessage(error) });
    }
  }

  private append(line: string): void {
    if (!this.file) return;
    try {
      const bytes = Buffer.byteLength(line);
      if (this.fileBytes + bytes > this.maxFileBytes && existsSync(this.file)) {
        renameSync(this.file, `${this.file}.1`);
        this.fileBytes = 0;
      }
      if (this.fileBytes === 0) {
        mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
        this.fileBytes = existsSync(this.file) ? statSync(this.file).size : 0;
      }
      appendFileSync(this.file, line, { mode: 0o600 });
      if (this.fileBytes === 0) chmodSync(this.file, 0o600);
      this.fileBytes += bytes;
    } catch (error) {
      this.logger.warn("could not write the desktop audit log", { error: errorMessage(error) });
    }
  }
}
