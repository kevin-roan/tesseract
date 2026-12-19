import {
  AbsoluteHostPathSchema,
  splitArgs,
  StartHostAppRunSchema,
  type HostAppRun,
  type HostAppRunLogs,
  type StartHostAppRun,
} from "@tesseract/protocol";
import type { Tone } from "@/lib/tone";

export type DefineRow = { id: number; key: string; value: string };

export type RunForm = { folder: string; defines: readonly DefineRow[]; args: string };

export type RunRequest = { ok: true; request: StartHostAppRun } | { ok: false; error: string };

export const RUN_LOG_TAIL = 300;
export const RUN_POLL_MS = 1500;
export const RUN_MAX_DEFINES = 32;

const DEFINE_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
const LINE_BREAK = /[\r\n\0]/;

export const RUN_COPY = {
  title: "Run on host",
  subtitle: "Flutter Linux app on the host display",
  entryTitle: "Run an app on the host",
  entrySubtitle: "Flutter Linux with dart-defines, shown on the host display",
  folder: "Project folder",
  folderPlaceholder: "/home/you/projects/app",
  folderHint: "Absolute path on the host, inside a linked project.",
  useLinked: "Use linked project",
  definesTitle: "Dart defines",
  keyLabel: "Name",
  valueLabel: "Value",
  keyPlaceholder: "API_BASE_URL",
  valuePlaceholder: "http://localhost:8000/api/v1",
  addDefine: "Add define",
  removeDefine: "Remove define",
  args: "Extra arguments",
  argsPlaceholder: "--release",
  argsHint: "Added after the defines. Quotes group words.",
  start: "Run",
  stop: "Stop",
  reload: "Hot reload",
  restart: "Restart",
  showScreen: "Show screen",
  logsTitle: "Output",
  noLogs: "No output yet.",
  displayTitle: "Host display",
  noFolder: "Enter the project folder.",
  badFolder: "The folder must be an absolute path.",
  tooMany: `At most ${RUN_MAX_DEFINES} defines.`,
  unlocked: "Unlock the host to run an app.",
  defaultError: "The run could not start.",
} as const;

export const defineKeyError = (key: string): string | null => (DEFINE_KEY.test(key) ? null : `"${key}" is not a valid define name.`);

export function newDefineRow(id: number): DefineRow {
  return { id, key: "", value: "" };
}

export function buildRunRequest(form: RunForm): RunRequest {
  const folder = form.folder.trim();
  if (!folder) return { ok: false, error: RUN_COPY.noFolder };
  if (!AbsoluteHostPathSchema.safeParse(folder).success) return { ok: false, error: RUN_COPY.badFolder };

  const defines: Record<string, string> = {};
  let filled = 0;
  for (const row of form.defines) {
    const key = row.key.trim();
    if (!key && !row.value) continue;
    if (!key) return { ok: false, error: "A define needs a name." };
    const keyError = defineKeyError(key);
    if (keyError) return { ok: false, error: keyError };
    if (LINE_BREAK.test(row.value)) return { ok: false, error: `The value of ${key} must be one line.` };
    if (Object.hasOwn(defines, key)) return { ok: false, error: `${key} is defined twice.` };
    defines[key] = row.value;
    filled += 1;
  }
  if (filled > RUN_MAX_DEFINES) return { ok: false, error: RUN_COPY.tooMany };

  let args: string[];
  try {
    args = splitArgs(form.args);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The arguments could not be read." };
  }

  const parsed = StartHostAppRunSchema.safeParse({
    target: "flutter-linux",
    cwd: folder,
    ...(filled > 0 ? { dartDefines: defines } : {}),
    ...(args.length > 0 ? { args } : {}),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? RUN_COPY.defaultError };
  return { ok: true, request: parsed.data };
}

export const isRunLive = (run: HostAppRun | null | undefined): boolean => run?.state === "starting" || run?.state === "ready";

export const runStateLabel = (run: HostAppRun | null | undefined): string => {
  if (!run) return "Idle";
  const labels: Record<HostAppRun["state"], string> = {
    starting: "Starting",
    ready: "Running",
    failed: "Failed",
    stopped: "Stopped",
    exited: "Exited",
  };
  return labels[run.state];
};

export const runStateTone = (run: HostAppRun | null | undefined): Tone => {
  if (!run) return "neutral";
  if (run.state === "ready") return "success";
  if (run.state === "failed") return "danger";
  if (run.state === "starting") return "warning";
  return "neutral";
};

export type RunLogs = { lines: string[]; next: number };

export const EMPTY_RUN_LOGS: RunLogs = { lines: [], next: 0 };

export function appendRunLogs(current: RunLogs, result: HostAppRunLogs, limit = RUN_LOG_TAIL): RunLogs {
  const fresh = result.lines.filter((line) => line.seq >= current.next).map((line) => line.text);
  return { lines: [...current.lines, ...fresh].slice(-limit), next: Math.max(current.next, result.next) };
}
