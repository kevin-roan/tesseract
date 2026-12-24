import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import type { ReceivedFile } from "@tesseract/protocol";
import type { Config } from "../config";
import { forbidden, notFound } from "../core/errors";
import { withFolderTimeout } from "./host-folders";

const MAX_FILES = 500;
/** Hidden files and Taildrop's own `.partial` / `.deleted` leftovers. */
const IGNORED = /^\.|\.(partial|deleted)$/;

const errorCode = (error: unknown) => (error as NodeJS.ErrnoException | null)?.code;

async function describe(dir: string, name: string): Promise<ReceivedFile | null> {
  try {
    const info = await lstat(join(dir, name));
    return info.isFile() ? { name, sizeBytes: info.size, receivedAt: info.mtime.toISOString() } : null;
  } catch (error) {
    if (errorCode(error) === "ENOENT") return null;
    throw error;
  }
}

/** The computer's Taildrop folder. Top-level regular files only: no folders, links or unfinished transfers. */
export class ReceivedFileService {
  constructor(private readonly config: Pick<Config, "taildropDir">) {}

  async list(): Promise<ReceivedFile[]> {
    const dir = this.config.taildropDir;
    if (dir === null) return [];
    return withFolderTimeout(async () => {
      const names = await readdir(dir).catch((error: unknown) => {
        if (errorCode(error) === "ENOENT") return [];
        throw forbidden("The received files folder is not readable");
      });
      const files = await Promise.all(names.filter((name) => !IGNORED.test(name)).map((name) => describe(dir, name)));
      return files
        .filter((file) => file !== null)
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
        .slice(0, MAX_FILES);
    });
  }

  async resolve(name: string): Promise<{ file: ReceivedFile; path: string }> {
    const dir = this.config.taildropDir;
    const file = dir === null || IGNORED.test(name) ? null : await withFolderTimeout(() => describe(dir, name));
    if (dir === null || file === null) throw notFound(`Received file ${name} not found`);
    return { file, path: join(dir, name) };
  }
}
