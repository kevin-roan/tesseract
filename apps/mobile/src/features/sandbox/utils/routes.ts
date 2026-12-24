import { AGENT_SESSION_ID_PATTERN, TERMINAL_KINDS, normalizeProjectId, type TerminalKind } from "@tesseract/protocol";

import type { TerminalLaunch } from "../types";

const NEW_ROUTE_ID = "new";

export const PROVIDERS_ROUTE = "/settings/providers";
/** Outside the providers folder: a provider may have the id `new`. */
export const ADD_PROVIDER_ROUTE = "/settings/add-provider";

type Param = string | string[] | undefined;

export const firstParam = (value: Param): string | undefined => (Array.isArray(value) ? value[0] : value);

const isTerminalKind = (value: string | undefined): value is TerminalKind =>
  value !== undefined && (TERMINAL_KINDS as readonly string[]).includes(value);

export function projectIdParam(value: Param): string | null {
  const raw = firstParam(value);
  return raw ? normalizeProjectId(raw) : null;
}

const FORK_PARAM_VALUE = "1";

type TerminalParams = { id?: Param; kind?: Param; projectId?: Param; resume?: Param; fork?: Param };

export function terminalLaunchFromParams(params: TerminalParams): TerminalLaunch | null {
  if (firstParam(params.id) !== NEW_ROUTE_ID) return null;
  const raw = firstParam(params.kind);
  const kind = isTerminalKind(raw) ? raw : "shell";
  const projectId = projectIdParam(params.projectId);
  const resume = kind === "claude" ? firstParam(params.resume) : undefined;
  const resumeSessionId = resume && AGENT_SESSION_ID_PATTERN.test(resume) ? resume : undefined;
  const forkSession = Boolean(resumeSessionId) && firstParam(params.fork) === FORK_PARAM_VALUE;
  return {
    kind,
    ...(projectId ? { projectId } : {}),
    ...(resumeSessionId ? { resumeSessionId } : {}),
    ...(forkSession ? { forkSession } : {}),
  };
}

export function terminalLaunchParams({ kind, projectId, resumeSessionId, forkSession }: TerminalLaunch): { id: string } & Record<string, string> {
  return {
    id: NEW_ROUTE_ID,
    kind,
    ...(projectId ? { projectId } : {}),
    ...(resumeSessionId ? { resume: resumeSessionId } : {}),
    ...(resumeSessionId && forkSession ? { fork: FORK_PARAM_VALUE } : {}),
  };
}

export const isNewRoute = (id: Param): boolean => firstParam(id) === NEW_ROUTE_ID;
