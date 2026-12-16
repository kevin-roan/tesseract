import { Database } from "bun:sqlite";
import { chmodSync } from "node:fs";

export type InstanceLock = { release(): void };

/** Holds an exclusive SQLite lock on `path`; the OS drops it when the process dies. Null when another process has it. */
export function acquireInstanceLock(path: string): InstanceLock | null {
  const db = new Database(path, { create: true });
  try {
    chmodSync(path, 0o600);
    db.run("PRAGMA busy_timeout = 250");
    db.run("BEGIN EXCLUSIVE");
  } catch (error) {
    db.close();
    if ((error as { code?: string }).code === "SQLITE_BUSY") return null;
    throw error;
  }
  return { release: () => db.close() };
}

export function instanceLockHeld(path: string): boolean {
  let lock: InstanceLock | null;
  try {
    lock = acquireInstanceLock(path);
  } catch {
    return false;
  }
  lock?.release();
  return lock === null;
}
