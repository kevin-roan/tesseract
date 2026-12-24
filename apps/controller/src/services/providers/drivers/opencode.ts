import type { ProviderAuth } from "@tesseract/protocol";
import { listOpencodeModels, opencodeArgs } from "../../opencode";
import { OpencodeStreamParser } from "../../opencode-stream";
import { asList, asObject, asString, findJson } from "../json";
import type { AgentDriver } from "../types";

const MAX_LABEL_NAMES = 3;

/** `opencode auth list --format json`: only the services' names are kept, as a connection's label is the user's own text. */
export function parseOpencodeAuth(stdout: string): ProviderAuth {
  const listed = findJson(stdout);
  if (!Array.isArray(listed)) return { state: "unknown", label: null };
  const names = listed
    .map(asObject)
    .filter((entry) => asList(entry.connections).length > 0)
    .flatMap((entry) => asString(entry.name) ?? asString(entry.id) ?? []);
  if (names.length === 0) return { state: "signed_out", label: null };
  const rest = names.length - MAX_LABEL_NAMES;
  return { state: "signed_in", label: `${names.slice(0, MAX_LABEL_NAMES).join(", ")}${rest > 0 ? ` +${rest}` : ""}` };
}

export const opencodeDriver: AgentDriver = {
  agent: "opencode",
  interactive: false,
  takesEffort: true,
  knownModels: [],
  knownEfforts: [],

  command(run) {
    const { argv, stdin } = opencodeArgs(run.prompt, run.mode, {
      resumeSessionId: run.resumeSessionId,
      forkSession: run.forkSession,
      model: run.model,
      effort: run.effort,
      attachments: run.attachments,
      standalone: run.ownEnv,
    });
    const [subcommand = "run", ...options] = argv;
    return { argv: [subcommand, ...run.launchArgs, ...options], stdin };
  },

  parser: () => new OpencodeStreamParser(),

  async probe({ exec }) {
    const [auth, listed] = await Promise.all([exec(["auth", "list", "--format", "json"]), listOpencodeModels(exec)]);
    const models = listed.models.map((id) => ({ id, label: id, efforts: listed.efforts[id] ?? [] }));
    return { auth: parseOpencodeAuth(auth.stdout), models, defaultEfforts: [], usableSignedOut: models.length > 0 };
  },
};
