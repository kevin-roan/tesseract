import { z } from "zod";
import { APP_RUN_ACTIONS, APP_RUN_STATES, APP_VIEWER_KINDS, MAX_REVERSE_PORTS, RUN_TARGETS } from "../constants";
import { AppRunIdSchema, PortSchema, ProcessIdSchema, ProjectIdSchema, TimestampSchema } from "./primitives";
import { AbsoluteHostPathSchema } from "./projects";

export const RunTargetSchema = z.enum(RUN_TARGETS);
export type RunTarget = z.infer<typeof RunTargetSchema>;

export const AppRunStateSchema = z.enum(APP_RUN_STATES);
export type AppRunState = z.infer<typeof AppRunStateSchema>;

export const AppRunActionSchema = z.enum(APP_RUN_ACTIONS);
export type AppRunAction = z.infer<typeof AppRunActionSchema>;

export const AppViewerKindSchema = z.enum(APP_VIEWER_KINDS);
export type AppViewerKind = z.infer<typeof AppViewerKindSchema>;

/** How the phone opens a ready run; `url` is null when the sandbox has no address the phone can reach. */
export const AppViewerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("url"), url: z.string().nullable(), localUrl: z.string() }),
  z.object({
    kind: z.literal("deeplink"),
    devClientUrl: z.string().nullable(),
    expoGoUrl: z.string(),
    manifestUrl: z.string(),
  }),
  z.object({ kind: z.literal("display") }),
  /** `serial`: the sandbox adb serial of the tunnelled host emulator. */
  z.object({ kind: z.literal("android"), serial: z.string() }),
  /** `udid`: the booted host iOS Simulator the run was opened on (open `/ui/ios` of the linked host daemon). */
  z.object({ kind: z.literal("ios"), udid: z.string().nullable() }),
  z.object({ kind: z.literal("none") }),
]);
export type AppViewer = z.infer<typeof AppViewerSchema>;

/** `dir`: project-relative folder the target runs in (a workspace package of a monorepo), null for the project root. */
export const RunTargetInfoSchema = z.object({
  target: RunTargetSchema,
  label: z.string(),
  dir: z.string().nullable(),
  available: z.boolean(),
  reason: z.string().nullable(),
  viewer: AppViewerKindSchema,
  actions: z.array(AppRunActionSchema),
});
export type RunTargetInfo = z.infer<typeof RunTargetInfoSchema>;

/** `processIds`: `[main]`, or `[metro, gradle]` for `rn-android`; `viewer` is set once `ready`. */
export const AppRunSchema = z.object({
  id: AppRunIdSchema,
  projectId: ProjectIdSchema,
  target: RunTargetSchema,
  dir: z.string().nullable(),
  state: AppRunStateSchema,
  port: PortSchema.nullable(),
  processIds: z.array(ProcessIdSchema),
  viewer: AppViewerSchema.nullable(),
  actions: z.array(AppRunActionSchema),
  error: z.string().nullable(),
  startedAt: TimestampSchema,
  readyAt: TimestampSchema.nullable(),
  endedAt: TimestampSchema.nullable(),
});
export type AppRun = z.infer<typeof AppRunSchema>;

/** Ports an `*-android` run forwards from the emulator to the controller's computer (`adb reverse tcp:P tcp:P`). */
export const ReversePortsSchema = z.array(PortSchema).max(MAX_REVERSE_PORTS);

/** `--dart-define` pairs of a Flutter run (`flutter-*` targets only; other targets reject them). */
export const DartDefinesSchema = z
  .record(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/), z.string().max(1024).refine((value) => !/[\r\n\0]/.test(value), "no newlines"))
  .refine((value) => Object.keys(value).length <= 32, "at most 32 dart defines");
export type DartDefines = z.infer<typeof DartDefinesSchema>;

/** Extra arguments appended to a Flutter run command (after the dart defines). */
export const RunArgsSchema = z.array(z.string().max(512).refine((value) => !/[\r\n\0]/.test(value), "no newlines")).max(32);
export type RunArgs = z.infer<typeof RunArgsSchema>;

export const StartAppRunSchema = z.object({
  target: RunTargetSchema,
  port: PortSchema.optional(),
  /** `flutter-*` targets only: appended as `--dart-define=K=V`. */
  dartDefines: DartDefinesSchema.optional(),
  /** `flutter-*` targets only: appended to `flutter run` after the dart defines. */
  args: RunArgsSchema.optional(),
  /** Added to the ports of the project's `tesseract.json` (`android.reversePorts`); ignored by other targets. */
  reversePorts: ReversePortsSchema.optional(),
});
export type StartAppRun = z.infer<typeof StartAppRunSchema>;

/** `tesseract.json` (`PROJECT_RUN_CONFIG_FILE`) in a project; unknown keys are kept for later use. */
export const ProjectRunConfigSchema = z.looseObject({
  android: z.looseObject({ reversePorts: ReversePortsSchema.optional() }).optional(),
});
export type ProjectRunConfig = z.infer<typeof ProjectRunConfigSchema>;

export const AppRunActionRequestSchema = z.object({ action: AppRunActionSchema });
export type AppRunActionRequest = z.infer<typeof AppRunActionRequestSchema>;

export const RunTargetListSchema = z.array(RunTargetInfoSchema);
export const AppRunListSchema = z.array(AppRunSchema);

/** A run started on the host machine itself (host daemon `POST /v1/host/app-runs`); its viewer is the host display. */
export const HostAppRunSchema = AppRunSchema.extend({ viewer: z.object({ kind: z.literal("display") }).nullable() });
export type HostAppRun = z.infer<typeof HostAppRunSchema>;

/** `GET /v1/host/display`: the host's screen stream. */
export const HostDisplayStatusSchema = z.object({
  available: z.boolean(),
  width: z.int().nonnegative(),
  height: z.int().nonnegative(),
  vnc: z.object({ available: z.boolean() }),
  /** VncAuth password for the noVNC page, or null on a loopback-only display without one. */
  password: z.string().nullable().optional(),
  /** Why the display is unavailable (what to install), when it is. */
  reason: z.string().nullable().optional(),
});
export type HostDisplayStatus = z.infer<typeof HostDisplayStatusSchema>;

/** `POST /v1/host/app-runs`: a Flutter Linux run of a host folder, named by absolute `cwd` or by a linked project `projectId` (+ optional `dir`). */
export const StartHostAppRunSchema = StartAppRunSchema.extend({
  cwd: AbsoluteHostPathSchema.optional(),
  projectId: ProjectIdSchema.optional(),
  dir: z.string().max(512).optional(),
});
export type StartHostAppRun = z.infer<typeof StartHostAppRunSchema>;

/** One line of a host run's output (`GET /v1/host/app-runs/:id/logs`). */
export const HostAppRunLogLineSchema = z.object({
  seq: z.int().nonnegative(),
  stream: z.enum(["stdout", "stderr", "system"]),
  text: z.string(),
});
export type HostAppRunLogLine = z.infer<typeof HostAppRunLogLineSchema>;

/** The kept lines (at most 1000) with `seq > after`; poll again with `after = next`. */
export const HostAppRunLogsSchema = z.object({
  lines: z.array(HostAppRunLogLineSchema),
  next: z.int().nonnegative(),
});
export type HostAppRunLogs = z.infer<typeof HostAppRunLogsSchema>;

export const HostAppRunLogsQuerySchema = z.object({ after: z.coerce.number().int().nonnegative().optional() });
export type HostAppRunLogsQuery = z.infer<typeof HostAppRunLogsQuerySchema>;

/** `POST /v1/host/app-runs/:id/actions`: hot reload or restart a ready host run. */
export const HostAppRunActionRequestSchema = z.object({ action: z.enum(["reload", "restart"]) });
export type HostAppRunActionRequest = z.infer<typeof HostAppRunActionRequestSchema>;
