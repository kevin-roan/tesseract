import { migrateLegacyInstall } from "../src/core/legacy";
import { firstSubcommand, parseArgs } from "./args";
import { GLOBAL_FLAGS } from "./constants";
import { commandHelp, generalHelp } from "./help";
import { processIo } from "./io";
import { CLI_LABELS } from "./labels";
import { cliFeatures } from "./features";
import { COMMANDS, findCommand } from "./registry";
import { createRuntime, currentRuntimeInput, type CliRuntime } from "./runtime";
import { EXIT, type CliCommand, type CliContext, type CliIo } from "./types";

export interface MainOptions {
  io?: CliIo;
  runtime?: CliRuntime;
  signal?: AbortSignal;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

const FLAG_COMMANDS = COMMANDS.filter((command) => "flag" in command.trigger);
const FLAG_COMMAND_VALUES = FLAG_COMMANDS.flatMap((command) => command.valueFlags ?? []);

function print(io: CliIo, lines: readonly string[]): number {
  for (const line of lines) io.stdout(line);
  return EXIT.ok;
}

function usageFailure(io: CliIo, json: boolean, message: string): number {
  if (json) io.stdout(JSON.stringify({ ok: false, error: { code: "invalid_argument", message } }, null, 2));
  else io.stderr(message);
  return EXIT.usage;
}

function flagCommand(argv: readonly string[]): CliCommand | null {
  const { flags } = parseArgs(argv, []);
  return FLAG_COMMANDS.find((command) => "flag" in command.trigger && flags.has(command.trigger.flag)) ?? null;
}

function allowedFlags(command: CliCommand): Set<string> {
  return new Set<string>([
    ...GLOBAL_FLAGS,
    ...(command.flags ?? []),
    ...(command.valueFlags ?? []),
    ...("flag" in command.trigger ? [command.trigger.flag] : []),
  ]);
}

export async function main(argv: string[], options: MainOptions = {}): Promise<number> {
  const io = options.io ?? processIo;
  const separator = argv.indexOf("--");
  const headArgv = separator === -1 ? argv : argv.slice(0, separator);
  const json = headArgv.includes("--json");
  const env = options.env ?? process.env;
  const runtime = options.runtime ?? createRuntime(currentRuntimeInput());
  const features = await cliFeatures(env, runtime.configFile);
  const activeFlag = flagCommand(headArgv);
  const subcommand = firstSubcommand(headArgv, FLAG_COMMAND_VALUES);
  if (subcommand === "help") {
    const restAfterHelp = headArgv.slice(headArgv.indexOf("help") + 1);
    const target = restAfterHelp.find((arg) => arg === "--cli") ?? restAfterHelp.find((arg) => !arg.startsWith("-"));
    const command = target ? findCommand(target) : null;
    if (target && !command) return usageFailure(io, json, CLI_LABELS.unknown(target));
    return print(io, command ? commandHelp(command, features) : generalHelp(COMMANDS, features));
  }
  const knownSubcommand = subcommand ? findCommand(subcommand) : null;
  const hasCliFlag = activeFlag?.name === "--cli" && !knownSubcommand;
  const command = hasCliFlag ? activeFlag : subcommand ? knownSubcommand : activeFlag;
  if (!command || (!hasCliFlag && subcommand && "flag" in command.trigger)) {
    if (!subcommand && argv.every((arg) => GLOBAL_FLAGS.includes(arg.replace(/^--/, "") as (typeof GLOBAL_FLAGS)[number]))) {
      return print(io, generalHelp(COMMANDS, features));
    }
    const offender = subcommand ?? argv.find((arg) => arg.startsWith("-")) ?? "";
    return usageFailure(io, json, CLI_LABELS.unknown(offender));
  }
  const { flags, values, positional } = parseArgs(argv, command.valueFlags ?? []);
  if (flags.has("help")) return print(io, commandHelp(command, features));
  const allowed = allowedFlags(command);
  const unknown = [...flags, ...values.keys()].find((flag) => !allowed.has(flag));
  if (unknown) return usageFailure(io, json, CLI_LABELS.unknown(`--${unknown}`));
  const context: CliContext = {
    argv,
    args: !hasCliFlag && subcommand ? positional.slice(1) : positional,
    flags,
    values,
    json,
    verbose: flags.has("verbose"),
    cwd: options.cwd ?? process.cwd(),
    env,
    io,
    runtime: options.runtime ?? migrated(runtime, io),
    signal: options.signal ?? new AbortController().signal,
    features,
  };
  return command.run(context);
}

function migrated(runtime: CliRuntime, io: CliIo): CliRuntime {
  try {
    migrateLegacyInstall(runtime.paths).messages.forEach((line) => io.stderr(line));
  } catch (error) {
    io.stderr(error instanceof Error ? error.message : String(error));
  }
  return runtime;
}

function interruptSignal(): AbortSignal {
  const controller = new AbortController();
  const onSignal = () => {
    if (controller.signal.aborted) process.exit(EXIT.interrupted);
    controller.abort();
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  return controller.signal;
}

if (import.meta.main) {
  main(process.argv.slice(2), { signal: interruptSignal() }).then(
    (code) => process.exit(code),
    (error: unknown) => {
      processIo.stderr(CLI_LABELS.failed(error instanceof Error ? error.message : String(error)));
      process.exit(EXIT.error);
    },
  );
}
