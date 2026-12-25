import { AGENT_RUN_MODES, type AgentRunMode } from "@tesseract/protocol";
import { guarded, usageError } from "../io";
import { CLI_LABELS } from "../labels";
import { defineCommand, EXIT, type CliContext } from "../types";
import { runTui } from "../tui/app";
import { connectController, resolveOrLinkProject } from "../tui/connection";
import { loadTuiConfig } from "../tui/settings";
import type { CliLaunchOptions } from "../tui/types";

const CLI_FLAGS = ["pick", "diff", "no-alt-screen"] as const;
const CLI_VALUE_FLAGS = ["path", "project", "session", "device", "provider", "model", "effort", "mode", "theme"] as const;

function parseMode(raw: string | undefined): AgentRunMode | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!(AGENT_RUN_MODES as readonly string[]).includes(trimmed)) {
    usageError(CLI_LABELS.invalidValue("mode", raw));
  }
  return trimmed as AgentRunMode;
}

export function buildCliLaunchOptions(context: CliContext): CliLaunchOptions {
  const flagPath = context.values.get("path")?.trim();
  if (context.args.length > 1 || (flagPath && context.args.length > 0)) usageError(CLI_LABELS.cli.onePath);
  const pathArg = flagPath || context.args[0];
  return {
    ...(pathArg ? { path: pathArg } : {}),
    ...(context.values.get("project")?.trim() ? { project: context.values.get("project")!.trim() } : {}),
    ...(context.values.get("session")?.trim() ? { session: context.values.get("session")!.trim() } : {}),
    ...(context.values.get("device")?.trim() ? { device: context.values.get("device")!.trim() } : {}),
    ...(context.values.get("provider")?.trim() ? { provider: context.values.get("provider")!.trim() } : {}),
    ...(context.values.get("model")?.trim() ? { model: context.values.get("model")!.trim() } : {}),
    ...(context.values.get("effort")?.trim() ? { effort: context.values.get("effort")!.trim() } : {}),
    ...(context.values.get("theme")?.trim() ? { theme: context.values.get("theme")!.trim() } : {}),
    mode: parseMode(context.values.get("mode")),
    pick: context.flags.has("pick"),
    openDiff: context.flags.has("diff"),
    altScreen: !context.flags.has("no-alt-screen"),
  };
}

async function runCliTui(context: CliContext): Promise<number> {
  const options = buildCliLaunchOptions(context);
  const config = await loadTuiConfig(context.runtime.configFile);
  const { connection, client } = await connectController({
    runtime: context.runtime,
    env: context.env,
    cwd: context.cwd,
    signal: context.signal,
    device: options.device,
    onStatus: (message) => {
      if (context.verbose) context.io.stderr(message);
    },
  });
  const { projects, project } = await resolveOrLinkProject(client, connection, {
    cwd: context.cwd,
    path: options.path,
    project: options.project,
    autoLink: !options.pick,
  });
  if (options.project && !project) {
    context.io.stderr(CLI_LABELS.cli.projectNotFound(options.project));
    return EXIT.error;
  }
  return runTui({
    client,
    connection,
    config,
    runtime: context.runtime,
    env: context.env,
    cwd: context.cwd,
    projects,
    initialProject: project,
    options,
    signal: context.signal,
  });
}

export const cliFlag = defineCommand({
  name: "--cli",
  trigger: { flag: "cli" },
  summary: CLI_LABELS.cli.summary,
  usage: CLI_LABELS.cli.usage,
  flags: CLI_FLAGS,
  valueFlags: CLI_VALUE_FLAGS,
  run: (context) => guarded(context, () => runCliTui(context)),
});

export default defineCommand({
  name: "cli",
  trigger: { subcommand: "cli" },
  summary: CLI_LABELS.cli.summary,
  usage: CLI_LABELS.cli.usage,
  flags: CLI_FLAGS,
  valueFlags: CLI_VALUE_FLAGS,
  run: (context) => guarded(context, () => runCliTui(context)),
});
