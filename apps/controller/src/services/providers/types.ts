import type { AgentKind, AgentRunMode, AgentRunUsage, ProviderAuth, Upload } from "@tesseract/protocol";
import type { Env, RunResult } from "../../core/exec";
import type { AgentEventBody, AgentStreamResult, AgentStreamUpdate } from "../agent-stream";

export type StreamParser = {
  parseLine(line: string): AgentStreamUpdate | null;
  /** For agents without a final result message: the result once the process exited. */
  finish?(): { events: AgentEventBody[]; result: AgentStreamResult } | null;
};

/** What only Claude's runs have. */
export type ClaudeRunOptions = { context?: string; permissionMode: string; hookArgs: readonly string[]; confidential?: string; unattended?: boolean };

export type DriverRun = {
  prompt: string;
  mode: AgentRunMode;
  model?: string;
  effort?: string;
  resumeSessionId?: string;
  /** Continue a copy of `resumeSessionId` under a new id. */
  forkSession?: boolean;
  /** With `forkSession`: the message the copy ends with; without it the whole session is copied. */
  forkAt?: string;
  attachments: readonly Upload[];
  uploadsDir: string;
  /** The user's extra arguments. They come before the driver's own, so those win. */
  launchArgs: readonly string[];
  /** The provider sets environment variables, which a CLI's shared background server would not see. */
  ownEnv: boolean;
  claude?: ClaudeRunOptions;
};

export type DriverCommand = { argv: string[]; stdin: string };

export type CliModel = { id: string; label: string; efforts: string[] };

export type ProbeFindings = {
  auth: ProviderAuth;
  models: CliModel[];
  defaultEfforts: string[];
  /** Works without signing in. */
  usableSignedOut?: boolean;
};

export type ProbeContext = {
  env: Env;
  /** Runs the CLI with a bounded time. The user's launch arguments are left out, as with them it could take the rest for a prompt. */
  exec(args: readonly string[]): Promise<RunResult<string>>;
};

/** A check that could not be finished; the message is shown to the user. */
export class ProbeError extends Error {}

export type AgentDriver = {
  agent: AgentKind;
  /** Stdin stays open during a run, for answers to the agent's questions. */
  interactive: boolean;
  takesEffort: boolean;
  /** Offered before the first check, and for custom models. */
  knownModels: readonly CliModel[];
  knownEfforts: readonly string[];
  command(run: DriverRun): DriverCommand;
  /** `prior` is what the resumed chat used so far, for CLIs that report a whole chat's tokens. */
  parser(prior: AgentRunUsage | null): StreamParser;
  probe(context: ProbeContext): Promise<ProbeFindings>;
};
