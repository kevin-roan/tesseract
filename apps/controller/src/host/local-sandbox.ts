import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Env } from "../core/exec";

const APP_NAME = "Tesseract";
const STACK_DIR = "sandbox";
const ENV_FILE = ".env";
const HOSTNAME_KEY = "TESSERACT_HOSTNAME";
const DEFAULT_SANDBOX_ID = "tesseract-sandbox";

/** The desktop app's sandbox stack env file (`<user data>/sandbox/.env`), the same place the app and the CLI write it. */
export function localSandboxEnvFile(env: Env, home: string, platform: NodeJS.Platform = process.platform): string {
  if (env.TESSERACT_LOCAL_SANDBOX_ENV_FILE) return env.TESSERACT_LOCAL_SANDBOX_ENV_FILE;
  const userData =
    env.TESSERACT_USER_DATA ||
    (platform === "darwin"
      ? join(home, "Library", "Application Support", APP_NAME)
      : platform === "win32"
        ? join(env.APPDATA || join(home, "AppData", "Roaming"), APP_NAME)
        : join(env.XDG_CONFIG_HOME || join(home, ".config"), APP_NAME));
  return join(userData, STACK_DIR, ENV_FILE);
}

function envValue(text: string, key: string): string | undefined {
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match || match[1] !== key) continue;
    const value = (match[2] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
    return value || undefined;
  }
  return undefined;
}

/** The `sandboxId` of the sandbox stack set up on this computer, or undefined when there is none. */
export function readLocalSandboxId(file: string | null): string | undefined {
  if (!file) return undefined;
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
  return envValue(text, HOSTNAME_KEY) ?? DEFAULT_SANDBOX_ID;
}
