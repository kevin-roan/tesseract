import { SyncState } from "../../src/core/syncback";
import { resolvePath } from "../../src/core/syncback/manifest";
import { ensureWorkspace, linkRepo, readPairing, serviceManaged, type WorkspaceRunner } from "../../src/core/host-workspace";
import { emit, syncEnvironment, usageError } from "../io";
import { CLI_LABELS } from "../labels";
import { EXIT, type CliContext } from "../types";
import { controllerCommand, workspaceLogFile } from "./unsafe-repo";

const LABELS = CLI_LABELS.syncDirect;

export interface DirectSyncResult {
  id: string;
  path: string;
  created: boolean;
  started: boolean;
  url: string;
}

/**
 * `tesseract --sync` without `--device`: link the current directory into this computer's direct access controller
 * (no copy, no sandbox). A folder pushed to a device before keeps that project id.
 */
export async function runDirectSync(context: CliContext): Promise<number> {
  if (context.flags.has("confidential")) usageError(LABELS.confidential);
  const root = await resolvePath(context.cwd);
  const existing = await new SyncState(syncEnvironment(context).stateDir).linkForPath(root);
  const runner: WorkspaceRunner = {
    command: controllerCommand(context),
    env: context.env,
    cwd: context.cwd,
    logFile: workspaceLogFile(context),
    signal: context.signal,
    managed: () => serviceManaged(context.env, context.runtime.platform),
  };
  const linked = await linkRepo(runner, root, existing && !existing.confidential ? { id: existing.projectId, restore: true } : {});
  const { pairing, started } = await ensureWorkspace(runner, await readPairing(runner));
  const result: DirectSyncResult = { id: linked.id, path: linked.path, created: linked.created, started, url: pairing.url };
  emit(context, result, (value) => [
    value.created ? LABELS.linked(value.path, value.id) : LABELS.alreadyLinked(value.path, value.id),
    value.started ? LABELS.started(value.url) : LABELS.running(value.url),
    context.features.sandbox ? LABELS.deviceHint : CLI_LABELS.projectsAutomatic,
  ]);
  return EXIT.ok;
}
