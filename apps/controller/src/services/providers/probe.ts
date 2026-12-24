import { PROVIDER_DRIVERS } from "@tesseract/protocol";
import { errorMessage } from "../../core/errors";
import { run, type Env, type RunResult } from "../../core/exec";
import { nowIso } from "../../core/time";
import type { ProviderCheck } from "./store";
import { ProbeError, type AgentDriver } from "./types";

const COMMAND_TIMEOUT_MS = 20_000;
const MAX_DETAIL_CHARS = 300;
const VERSION_PATTERN = /\d+\.\d+[\w.+-]*/;

export type ProbeTarget = {
  driver: AgentDriver;
  /** The name or path that was looked up. */
  command: string;
  binary: string | null;
  env: () => Env;
  redact: (text: string) => string;
};

function failure(command: string, result: RunResult<string>): string {
  if (result.timedOut) return `${command} did not answer in time.`;
  const detail = (result.error ?? (result.stderr.trim() || result.stdout.trim())).slice(-MAX_DETAIL_CHARS);
  return `${command} does not work: ${detail || `exit code ${result.code ?? "unknown"}`}`;
}

/** Looks at a provider's CLI without sending a prompt: is it there, does it start, is it signed in, which models has it. */
export async function probeProvider(target: ProbeTarget, previous: ProviderCheck | undefined): Promise<ProviderCheck> {
  const { driver, command, binary, redact } = target;
  const check: ProviderCheck = {
    state: "error",
    message: null,
    version: null,
    resolvedPath: binary,
    auth: { state: "unknown", label: null },
    models: previous?.models ?? [],
    defaultEfforts: previous?.defaultEfforts ?? [],
    checkedAt: nowIso(),
  };
  if (!binary) return { ...check, state: "not_installed", message: `${command} was not found.` };
  try {
    const env = target.env();
    const exec = (args: readonly string[]) => run([binary, ...args], { env, timeoutMs: COMMAND_TIMEOUT_MS });
    const version = await exec(["--version"]);
    if (!version.ok) return { ...check, message: redact(failure(command, version)) };
    const found = await driver.probe({ env, exec });
    const signedOut = found.auth.state === "signed_out" && !found.usableSignedOut;
    return {
      ...check,
      state: signedOut ? "signed_out" : "ready",
      message: signedOut ? `Run \`${PROVIDER_DRIVERS[driver.agent].loginCommand}\` to sign in.` : null,
      version: VERSION_PATTERN.exec(version.stdout)?.[0] ?? null,
      auth: found.auth,
      models: found.models.length > 0 ? found.models : check.models,
      defaultEfforts: found.models.length > 0 ? found.defaultEfforts : check.defaultEfforts,
      checkedAt: nowIso(),
    };
  } catch (error) {
    return { ...check, message: redact(error instanceof ProbeError ? error.message : `Could not check ${command}: ${errorMessage(error)}`) };
  }
}
