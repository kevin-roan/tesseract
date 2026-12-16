import { runPull, runPush, runRevert, runStatus } from "../../src/core/syncback";
import { guarded, syncEnvironment, usageError } from "../io";
import { CLI_LABELS } from "../labels";
import { defineCommand, EXIT, type CliContext } from "../types";
import { runDirectSync } from "./sync-direct";

/** `--sync`: direct access on this computer, or a copy to `--device NAME`. */
export function runSyncPush(context: CliContext): Promise<number> {
  if (!context.values.has("device")) return runDirectSync(context);
  if (!context.values.get("device")?.trim()) usageError(CLI_LABELS.missingArgument("--sync --device", "the device name"));
  return runPush(syncEnvironment(context), context.io, { confidential: context.flags.has("confidential") });
}

export const getFlag = defineCommand({
  name: "--get",
  trigger: { flag: "get" },
  feature: "sandbox",
  summary: CLI_LABELS.help.get,
  run: async (context) => {
    context.io.stderr(CLI_LABELS.getOnHost);
    return EXIT.error;
  },
});

export const syncFlag = defineCommand({
  name: "--sync",
  trigger: { flag: "sync" },
  summary: CLI_LABELS.help.sync,
  hostSummary: CLI_LABELS.hostHelp.sync,
  flags: ["confidential"],
  valueFlags: ["device"],
  run: (context) => guarded(context, () => runSyncPush(context)),
});

export const pullFlag = defineCommand({
  name: "--pull",
  trigger: { flag: "pull" },
  feature: "sandbox",
  summary: CLI_LABELS.help.pull,
  flags: ["dry-run", "force"],
  valueFlags: ["device"],
  run: (context) =>
    guarded(context, () =>
      runPull(syncEnvironment(context), context.io, { dryRun: context.flags.has("dry-run"), force: context.flags.has("force") }),
    ),
});

export const revertFlag = defineCommand({
  name: "--revert",
  trigger: { flag: "revert" },
  feature: "sandbox",
  summary: CLI_LABELS.help.revert,
  flags: ["force"],
  run: (context) => guarded(context, () => runRevert(syncEnvironment(context), context.io, { force: context.flags.has("force") })),
});

export const syncStatusFlag = defineCommand({
  name: "--sync-status",
  trigger: { flag: "sync-status" },
  feature: "sandbox",
  summary: CLI_LABELS.help.syncStatus,
  valueFlags: ["device"],
  run: (context) => guarded(context, () => runStatus(syncEnvironment(context), context.io)),
});

export const SYNC_FLAG_COMMANDS = [getFlag, syncFlag, pullFlag, revertFlag, syncStatusFlag] as const;
