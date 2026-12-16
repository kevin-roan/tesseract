import { existsSync } from "node:fs";
import type { Env } from "./exec";

/** Homebrew's prefixes: launchd starts the daemon with only `/usr/bin:/bin:/usr/sbin:/sbin` on PATH. */
const DARWIN_TOOL_DIRS = ["/opt/homebrew/bin", "/usr/local/bin"];
const TAILSCALE_APP_CLI = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";
/** Where tailscaled has no LocalAPI unix socket we can open: the macOS app and Windows. Their CLI talks to it for us. */
const CLI_IDENTITY_PLATFORMS: readonly NodeJS.Platform[] = ["darwin", "win32"];

/** PATH for finding host tools (adb, scrcpy, ffmpeg, tailscale), with Homebrew's prefixes appended on macOS. */
export function hostToolPath(env: Env, platform: NodeJS.Platform = process.platform): string {
  const path = env.PATH ?? "";
  if (platform !== "darwin") return path;
  return [path, ...DARWIN_TOOL_DIRS].filter(Boolean).join(":");
}

/** The CLI inside the macOS app (it crashes when run through a symlink on PATH), else `tailscale` on PATH plus Homebrew's prefixes. */
export function tailscaleBin(env: Env = process.env, platform: NodeJS.Platform = process.platform, exists: (path: string) => boolean = existsSync): string | null {
  if (platform === "darwin" && exists(TAILSCALE_APP_CLI)) return TAILSCALE_APP_CLI;
  return Bun.which("tailscale", { PATH: hostToolPath(env, platform) });
}

/**
 * The system Tailscale CLI to ask for identities (`status --json`, `whois --json`) on macOS and Windows, where the
 * system tailscaled has no LocalAPI socket at a known path; null elsewhere (Linux uses the socket) or when absent.
 */
export function systemTailscaleCli(env: Env = process.env, platform: NodeJS.Platform = process.platform, exists: (path: string) => boolean = existsSync): string | null {
  return CLI_IDENTITY_PLATFORMS.includes(platform) ? tailscaleBin(env, platform, exists) : null;
}
