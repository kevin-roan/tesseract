import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import type { ReceivedFile } from "../../shared/contracts/tailnet";
import { TAILDROP_IGNORED } from "./constants";

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === "ENOENT";
}

async function describeFile(path: string, name: string): Promise<ReceivedFile | null> {
  try {
    const info = await stat(path);
    return { name, path, sizeBytes: info.size, receivedAt: info.mtime.toISOString() };
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

/** Files in the Taildrop folder, newest first, without folders, hidden files and unfinished transfers. */
export async function listReceivedFiles(dir: string): Promise<ReceivedFile[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  const names = entries.filter((entry) => entry.isFile() && !TAILDROP_IGNORED.test(entry.name)).map((entry) => entry.name);
  const files = await Promise.all(names.map((name) => describeFile(join(dir, name), name)));
  return files.filter((file) => file !== null).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}
