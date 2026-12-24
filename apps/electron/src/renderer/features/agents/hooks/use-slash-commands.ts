import type { AgentKind } from "@tesseract/protocol";
import { controllerFetch, useApiQuery, useScopedClient } from "../../../app/data";
import type { SlashCommand } from "../../../components/Composer";
import { AGENTS_QUERY_KEYS, NO_PROJECT_KEY, SLASH_COMMANDS_STALE_MS } from "../constants";
import { fetchClaudeCommands, toSlashCommands } from "../slash-commands";

const NO_COMMANDS: readonly SlashCommand[] = [];

/** Claude's commands and skills; the other agents have none. */
export function useSlashCommands(projectId: string | null | undefined, agent: AgentKind | null): readonly SlashCommand[] {
  const enabled = useScopedClient() === null && agent === "claude";
  const query = useApiQuery(
    [...AGENTS_QUERY_KEYS.slashCommands, projectId ?? NO_PROJECT_KEY],
    async (client, signal) => toSlashCommands(await fetchClaudeCommands(client, controllerFetch(), projectId, signal)),
    { enabled, staleTime: SLASH_COMMANDS_STALE_MS, retry: false },
  );
  return !enabled || query.isError ? NO_COMMANDS : query.data ?? NO_COMMANDS;
}
