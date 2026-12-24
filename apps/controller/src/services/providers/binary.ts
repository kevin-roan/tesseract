import { readdirSync, readFileSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import type { AgentKind } from "@tesseract/protocol";
import type { Config } from "../../config";
import { resolveExecutable, type Env } from "../../core/exec";

const NPMRC_PREFIX = /^\s*prefix\s*=\s*(.+?)\s*$/m;

/** `~` and `~/…` are the user's home; anything else stays. */
export function expandHome(path: string, home: string): string {
  if (path === "~") return home;
  return path.startsWith("~/") ? join(home, path.slice(2)) : path;
}

function npmrcPrefix(home: string): string | null {
  try {
    const value = NPMRC_PREFIX.exec(readFileSync(join(home, ".npmrc"), "utf8"))?.[1]?.replace(/^["']|["']$/g, "");
    const path = value ? expandHome(value.replace(/\$\{HOME\}/g, home), home) : null;
    return path && isAbsolute(path) ? path : null;
  } catch {
    return null;
  }
}

function nvmBins(home: string): string[] {
  const root = join(home, ".nvm", "versions", "node");
  try {
    return readdirSync(root)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map((version) => join(root, version, "bin"));
  } catch {
    return [];
  }
}

/** Where the CLIs' installers put them. A daemon's PATH is not a login shell's, so these are searched after it. */
export function installDirs(home: string, env: Env = process.env): string[] {
  const prefixes = [env.NPM_CONFIG_PREFIX, npmrcPrefix(home)].filter((prefix): prefix is string => Boolean(prefix));
  return [
    ...[".local/bin", ".opencode/bin", ".bun/bin", ".npm-global/bin", ".volta/bin", ".local/share/pnpm"].map((dir) => join(home, dir)),
    ...prefixes.map((prefix) => join(prefix, "bin")),
    ...nvmBins(home),
    "/opt/homebrew/bin",
    "/usr/local/bin",
  ];
}

type BinaryConfig = Pick<Config, "home" | "claudeBin" | "codexBin" | "opencodeBin" | "antigravityBin" | "cursorBin">;

/** The CLI's name or path from `TESSERACT_*_BIN`, else its usual command. */
export function defaultBinary(config: BinaryConfig, agent: AgentKind): string {
  const bins: Record<AgentKind, string> = {
    claude: config.claudeBin,
    codex: config.codexBin,
    opencode: config.opencodeBin,
    antigravity: config.antigravityBin,
    cursor: config.cursorBin,
  };
  return bins[agent];
}

/** A name is looked up in PATH, then in the usual install places; a path is only that file. */
export function resolveBinary(name: string, home: string, env: Env = process.env): string | null {
  const wanted = expandHome(name, home);
  if (wanted.includes("/")) return resolveExecutable(wanted);
  return resolveExecutable(wanted, env.PATH) ?? resolveExecutable(wanted, installDirs(home, env).join(delimiter));
}

/** PATH for a CLI's process: its own folder comes last, so a script CLI finds the `node` installed next to it. */
export function pathWith(binary: string, path: string | undefined): string {
  const dir = dirname(binary);
  if (!path) return dir;
  return path.split(delimiter).includes(dir) ? path : `${path}${delimiter}${dir}`;
}
