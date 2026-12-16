import { table } from "./format";
import { CLI_LABELS } from "./labels";
import { DEFAULT_FEATURES, type FeatureFlags } from "../src/shared/features";
import { commandSummary, commandVisible } from "./features";
import type { CliCommand } from "./types";

function triggerName(command: CliCommand): string {
  return "flag" in command.trigger ? `--${command.trigger.flag}` : command.trigger.subcommand;
}

export function generalHelp(commands: readonly CliCommand[], features: FeatureFlags = DEFAULT_FEATURES): string[] {
  const visible = commands.filter((command) => commandVisible(command, features));
  const subcommands = visible.filter((command) => "subcommand" in command.trigger);
  const flags = visible.filter((command) => "flag" in command.trigger);
  return [
    CLI_LABELS.usage,
    features.sandbox ? CLI_LABELS.legacyUsage : CLI_LABELS.hostLegacyUsage,
    "",
    CLI_LABELS.commandsHeading,
    ...table(subcommands.map((command) => [triggerName(command), commandSummary(command, features)]), "  "),
    "",
    CLI_LABELS.flagsHeading,
    ...table(
      [
        ...flags.map((command) => [triggerName(command), commandSummary(command, features)]),
        ...(features.sandbox
          ? [
              ["--device NAME", CLI_LABELS.help.device],
              ["--confidential", CLI_LABELS.help.confidential],
              ["--dry-run", CLI_LABELS.help.dryRun],
              ["--force", CLI_LABELS.help.force],
            ]
          : []),
      ],
      "  ",
    ),
    "",
    CLI_LABELS.globalHeading,
    ...table(CLI_LABELS.globalFlags, "  "),
  ];
}

export function commandHelp(command: CliCommand, features: FeatureFlags = DEFAULT_FEATURES): string[] {
  return [commandSummary(command, features), "", ...(command.usage ?? [`${CLI_LABELS.name} ${triggerName(command)}`]).map((line) => `  ${line}`)];
}
