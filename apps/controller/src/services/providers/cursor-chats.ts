import { Database } from "bun:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Env } from "../../core/exec";
import { isObject, parseJson } from "./json";
import type { ForkContext } from "./types";

const STORE = "store.db";
const META_KEY = "0";
const BUSY_TIMEOUT_MS = 5_000;

/** Where `cursor-agent` keeps its chats: `<md5 of the directory>/<chat id>/store.db`. */
export function cursorChatsDir(env: Env): string {
  const own = env.CURSOR_CONFIG_DIR?.trim();
  if (own) return join(own, "chats");
  const xdg = env.XDG_CONFIG_HOME?.trim();
  return xdg ? join(xdg, "cursor", "chats") : join(env.HOME || homedir(), ".cursor", "chats");
}

/** The folder with the chat's own one in it. A `--workspace` in the launch arguments can make it another than that of `cwd`. */
function chatParent(chats: string, cwd: string, sessionId: string): string | null {
  if (!existsSync(chats)) return null;
  const own = createHash("md5").update(realpathSync(cwd)).digest("hex");
  const parent = [own, ...readdirSync(chats)].find((name) => existsSync(join(chats, name, sessionId, STORE)));
  return parent ? join(chats, parent) : null;
}

/** The metadata is JSON in hex; its `agentId` is the id Cursor goes on with. */
function renameChat(path: string, id: string): void {
  const db = new Database(path, { readwrite: true });
  try {
    const row = db.query<{ value: string }, [string]>("SELECT value FROM meta WHERE key = ?").get(META_KEY);
    const meta = parseJson(Buffer.from(row?.value ?? "", "hex").toString("utf8"));
    if (!isObject(meta)) throw new Error("this version of Cursor saves chats in a way that cannot be copied");
    const renamed = Buffer.from(JSON.stringify({ ...meta, agentId: id })).toString("hex");
    db.query("UPDATE meta SET value = ? WHERE key = ?").run(renamed, META_KEY);
  } finally {
    db.close();
  }
}

/** Cursor's CLI has no fork, so its chat is copied under a new id where `--resume` looks for it. */
export async function forkCursorChat({ sessionId, cwd, env, signal }: Pick<ForkContext, "sessionId" | "cwd" | "env" | "signal">): Promise<string> {
  signal.throwIfAborted();
  const parent = chatParent(cursorChatsDir(env), cwd, sessionId);
  if (!parent) throw new Error("Cursor no longer has it");
  const id = randomUUID();
  const target = join(parent, id);
  mkdirSync(target);
  try {
    const source = new Database(join(parent, sessionId, STORE), { readwrite: true });
    try {
      source.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
      source.query("VACUUM INTO ?").run(join(target, STORE));
    } finally {
      source.close();
    }
    renameChat(join(target, STORE), id);
  } catch (error) {
    rmSync(target, { recursive: true, force: true });
    throw error;
  }
  return id;
}
