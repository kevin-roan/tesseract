import { ensureWorkspaceRunning, readPairing, WorkspaceMovedError, type WorkspacePairing, type WorkspaceRunner } from "./runner";

export interface EnsuredWorkspace {
  pairing: WorkspacePairing;
  started: boolean;
}

/** Follows a controller that already runs at another address instead of failing. */
export async function ensureWorkspace(runner: WorkspaceRunner, pairing: WorkspacePairing): Promise<EnsuredWorkspace> {
  try {
    return { pairing, started: await ensureWorkspaceRunning(runner, pairing.localUrl) };
  } catch (error) {
    if (!(error instanceof WorkspaceMovedError)) throw error;
    const current = await readPairing(runner);
    return { pairing: current, started: await ensureWorkspaceRunning(runner, current.localUrl) };
  }
}
