import { z } from "zod";
import { AGENT_KINDS, AGENT_RUN_MODELS, AGENT_RUN_MODES, AGENT_RUN_STATES, AGENT_SESSION_ID_PATTERN, DEFAULT_AGENT_KIND, LIMITS, OPENCODE_MODEL_PATTERN } from "../constants";
import { AgentRunIdSchema, ProjectIdSchema, SequenceSchema, TimestampSchema, UploadIdSchema } from "./primitives";
import { UploadSchema } from "./uploads";

export const AgentRunStateSchema = z.enum(AGENT_RUN_STATES);
export type AgentRunState = z.infer<typeof AgentRunStateSchema>;

export const AgentRunModeSchema = z.enum(AGENT_RUN_MODES);
export type AgentRunMode = z.infer<typeof AgentRunModeSchema>;

export const AgentRunModelSchema = z.enum(AGENT_RUN_MODELS);
export type AgentRunModel = z.infer<typeof AgentRunModelSchema>;

export const AgentKindSchema = z.enum(AGENT_KINDS);
export type AgentKind = z.infer<typeof AgentKindSchema>;

export const OpencodeModelSchema = z.string().trim().regex(OPENCODE_MODEL_PATTERN, "Must be an opencode model, provider/model");

/** A Claude model alias, or an opencode `provider/model`. */
export const AgentModelSchema = z.union([AgentRunModelSchema, OpencodeModelSchema]);
export type AgentModel = z.infer<typeof AgentModelSchema>;

/** `available` is false when opencode is not installed; `models` lists what `opencode models` reports. */
export const OpencodeModelListSchema = z.object({
  available: z.boolean(),
  models: z.array(z.string()),
});
export type OpencodeModelList = z.infer<typeof OpencodeModelListSchema>;

const TokenCountSchema = z.number().int().nonnegative();

/** Token usage reported by the `result` message of a `claude -p` run. */
export const AgentRunUsageSchema = z.object({
  inputTokens: TokenCountSchema,
  outputTokens: TokenCountSchema,
  cacheReadTokens: TokenCountSchema,
  cacheWriteTokens: TokenCountSchema,
  /** input + output + cache read + cache write. */
  totalTokens: TokenCountSchema,
});
export type AgentRunUsage = z.infer<typeof AgentRunUsageSchema>;

export const AgentQuestionOptionSchema = z.object({ label: z.string().min(1), description: z.string().default("") });
export type AgentQuestionOption = z.infer<typeof AgentQuestionOptionSchema>;

export const AgentQuestionItemSchema = z.object({
  question: z.string().min(1),
  /** Short tab label, e.g. "Languages". */
  header: z.string().default(""),
  multiSelect: z.boolean().default(false),
  options: z.array(AgentQuestionOptionSchema),
});
export type AgentQuestionItem = z.infer<typeof AgentQuestionItemSchema>;

/** Questions Claude asked in the middle of a run (its AskUserQuestion tool). */
export const AgentQuestionSchema = z.object({ id: z.string().min(1), questions: z.array(AgentQuestionItemSchema).min(1) });
export type AgentQuestion = z.infer<typeof AgentQuestionSchema>;

/** One list of answers per question, in order: option labels and/or the user's own text. `null` skips the questions. */
export const AnswerAgentQuestionSchema = z.object({
  questionId: z.string().min(1),
  answers: z.array(z.array(z.string().trim().min(1).max(LIMITS.maxQuestionAnswerLength)).min(1)).min(1).nullable(),
});
export type AnswerAgentQuestion = z.infer<typeof AnswerAgentQuestionSchema>;

export const AgentRunSchema = z.object({
  id: AgentRunIdSchema,
  projectId: ProjectIdSchema.nullable(),
  prompt: z.string(),
  /** Short title Claude wrote for the chat (`autoTitle`), shared by its follow-ups; null until written or when not asked for. */
  title: z.string().nullable().default(null),
  /** Permission mode the run was started with; null means the controller default (`TESSERACT_CLAUDE_PERMISSION_MODE`). */
  mode: AgentRunModeSchema.nullable().default(null),
  /** Agent that ran it; older runs are Claude's. */
  agent: AgentKindSchema.default(DEFAULT_AGENT_KIND),
  /** Model the run was started with (a Claude alias, or opencode's `provider/model`); null means the agent's default. */
  model: AgentModelSchema.nullable().default(null),
  attachments: z.array(UploadSchema).default([]),
  sessionId: z.string().nullable(),
  /** Session this run resumed (`resumeSessionId`); links a follow-up to its chat even when Claude reports a new session id. */
  resumedSessionId: z.string().nullable().optional(),
  /** Claude account the run used (its config dir holds the session); older runs have null (the primary account). */
  claudeAccountId: z.string().nullable().default(null),
  state: AgentRunStateSchema,
  startedAt: TimestampSchema,
  endedAt: TimestampSchema.nullable(),
  /** Tokens used, from Claude's `result` message; null until the run ends (or when Claude reported none). */
  usage: AgentRunUsageSchema.nullable(),
  result: z.string().nullable(),
  error: z.string().nullable(),
  /** Set while the run waits for the user to answer; the run stays `running`. */
  pendingQuestion: AgentQuestionSchema.nullable().optional(),
  /** Set while the run is archived; running runs are never archived. */
  archivedAt: TimestampSchema.nullable(),
});
export type AgentRun = z.infer<typeof AgentRunSchema>;

const eventBase = { seq: SequenceSchema, ts: TimestampSchema };

export const AgentRunTextEventSchema = z.object({ kind: z.literal("text"), ...eventBase, text: z.string() });
/** The model's reasoning between tool calls. */
export const AgentRunThinkingEventSchema = z.object({ kind: z.literal("thinking"), ...eventBase, text: z.string() });
export const AgentRunToolUseEventSchema = z.object({
  kind: z.literal("tool_use"),
  ...eventBase,
  tool: z.string(),
  summary: z.string(),
});
export const AgentRunToolResultEventSchema = z.object({
  kind: z.literal("tool_result"),
  ...eventBase,
  tool: z.string().nullable(),
  isError: z.boolean(),
  summary: z.string(),
});
export const AgentRunSystemEventSchema = z.object({ kind: z.literal("system"), ...eventBase, text: z.string() });

export const AgentRunEventSchema = z.discriminatedUnion("kind", [
  AgentRunTextEventSchema,
  AgentRunThinkingEventSchema,
  AgentRunToolUseEventSchema,
  AgentRunToolResultEventSchema,
  AgentRunSystemEventSchema,
]);
export type AgentRunEvent = z.infer<typeof AgentRunEventSchema>;
export type AgentRunEventKind = AgentRunEvent["kind"];

export const AgentRunDetailSchema = AgentRunSchema.extend({
  events: z.array(AgentRunEventSchema),
});
export type AgentRunDetail = z.infer<typeof AgentRunDetailSchema>;

export const AgentShellSchema = z.object({
  id: z.string(),
  command: z.string(),
  running: z.boolean(),
});
export type AgentShell = z.infer<typeof AgentShellSchema>;
export const AgentShellListSchema = z.array(AgentShellSchema);

export const AgentShellLogSchema = z.object({
  text: z.string(),
  truncated: z.boolean(),
});
export type AgentShellLog = z.infer<typeof AgentShellLogSchema>;

export const StartAgentRunSchema = z.object({
  projectId: ProjectIdSchema.optional(),
  prompt: z.string().trim().min(1).max(LIMITS.maxPromptLength),
  /** Defaults to Claude. A follow-up has to use the agent its chat began with. */
  agent: AgentKindSchema.optional(),
  mode: AgentRunModeSchema.optional(),
  model: AgentModelSchema.optional(),
  /** Have Claude write a short title for a new chat; follow-ups keep their chat's title. */
  autoTitle: z.boolean().optional(),
  /** Uploads (see `POST /v1/uploads`) Claude should read; their sandbox paths are appended to the prompt. */
  attachmentIds: z.array(UploadIdSchema).max(LIMITS.maxRunAttachments).optional(),
  resumeSessionId: z
    .string()
    .trim()
    .regex(AGENT_SESSION_ID_PATTERN, "Must be a Claude session id (letters, digits, '.', '_' or '-', starting with a letter or digit)")
    .optional(),
}).refine((body) => body.model === undefined || (body.agent === "opencode") === OPENCODE_MODEL_PATTERN.test(body.model), {
  message: "model must be opus, sonnet or haiku for Claude, provider/model for opencode",
  path: ["model"],
});
export type StartAgentRun = z.infer<typeof StartAgentRunSchema>;

export const AgentRunQuerySchema = z.object({
  projectId: ProjectIdSchema.optional(),
  archived: z.enum(["1", "0", "true", "false"]).optional(),
});
export type AgentRunQuery = z.infer<typeof AgentRunQuerySchema>;

const agentRunIds = z.array(AgentRunIdSchema).min(1).max(LIMITS.maxAgentRunBatch);

/** Either `ids` or `all: true` (every finished run, optionally of one project). Running runs are skipped. */
export const ArchiveAgentRunsSchema = z.union([
  z.object({ ids: agentRunIds, archived: z.boolean() }),
  z.object({ all: z.literal(true), archived: z.boolean(), projectId: ProjectIdSchema.optional() }),
]);
export type ArchiveAgentRuns = z.infer<typeof ArchiveAgentRunsSchema>;

/** Either `ids` or `all: true`; `archived` narrows `all` to archived (`true`) or non-archived (`false`) runs. Running runs are skipped. */
export const DeleteAgentRunsSchema = z.union([
  z.object({ ids: agentRunIds }),
  z.object({ all: z.literal(true), projectId: ProjectIdSchema.optional(), archived: z.boolean().optional() }),
]);
export type DeleteAgentRuns = z.infer<typeof DeleteAgentRunsSchema>;

/** Chats to delete: Claude session ids (their transcripts and runs) and/or agent run ids. Running chats are skipped. */
export const DeleteSessionsSchema = z
  .object({
    sessionIds: z.array(z.string().trim().regex(AGENT_SESSION_ID_PATTERN)).max(LIMITS.maxAgentRunBatch).default([]),
    runIds: z.array(AgentRunIdSchema).max(LIMITS.maxAgentRunBatch).default([]),
  })
  .refine((body) => body.sessionIds.length + body.runIds.length > 0, "Name at least one chat");
export type DeleteSessions = z.input<typeof DeleteSessionsSchema>;

export const AgentRunBatchResultSchema = z.object({ count: z.int().nonnegative() });
export type AgentRunBatchResult = z.infer<typeof AgentRunBatchResultSchema>;

export const StatusEventSchema = z.object({
  project: z.string().trim().min(1).max(128).nullable(),
  status: z.string().trim().min(1).max(64),
  platform: z.string().trim().min(1).max(64).optional(),
  stage: z.string().trim().min(1).max(64).optional(),
  message: z.string().max(LIMITS.maxStatusMessageLength),
  ts: TimestampSchema,
});
export type StatusEvent = z.infer<typeof StatusEventSchema>;

export const StatusEventInputSchema = StatusEventSchema.omit({ ts: true });
export type StatusEventInput = z.infer<typeof StatusEventInputSchema>;
