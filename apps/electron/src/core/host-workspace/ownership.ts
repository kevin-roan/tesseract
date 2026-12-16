import { runCommand, type CommandResult } from "../process";
import { HOST_WORKSPACE } from "./constants";

type Run = (file: string, args: string[], options: { timeoutMs: number; env: NodeJS.ProcessEnv }) => Promise<Pick<CommandResult, "code">>;

export function serviceQuery(platform: NodeJS.Platform, uid: number): { file: string; args: string[] } | null {
  if (platform === "darwin") return { file: "launchctl", args: ["print", `gui/${uid}/${HOST_WORKSPACE.serviceLabel}`] };
  if (platform === "linux") return { file: "systemctl", args: ["--user", "is-enabled", "--quiet", HOST_WORKSPACE.serviceUnit] };
  return null;
}

/** `tesseract server install` runs the controller as a login service: only that service starts and stops it. */
export async function serviceManaged(env: NodeJS.ProcessEnv, platform: NodeJS.Platform = process.platform, run: Run = runCommand): Promise<boolean> {
  const query = serviceQuery(platform, process.getuid?.() ?? 0);
  if (!query) return false;
  return (await run(query.file, query.args, { timeoutMs: HOST_WORKSPACE.serviceTimeoutMs, env })).code === 0;
}
