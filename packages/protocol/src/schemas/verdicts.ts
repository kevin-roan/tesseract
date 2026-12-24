import { z } from "zod";
import {
  LIMITS,
  VERDICT_ACTION_KINDS,
  VERDICT_ACTION_STATES,
  VERDICT_CHAT_STATUSES,
  VERDICT_STATES,
} from "../constants";
import { agentRunChoice, type AgentRunChoice, agentRunChoiceFields, AgentRunModeSchema, EFFORT_ISSUE, effortFitsAgent, MODEL_ISSUE, modelFitsAgent } from "./agent";
import { BuildProfileSchema } from "./builds";
import { AgentRunIdSchema, ProjectIdSchema, TimestampSchema, VerdictIdSchema } from "./primitives";
import { BuildTargetSchema, ProjectGitActionSchema } from "./projects";

export const VerdictStateSchema = z.enum(VERDICT_STATES);
export type VerdictState = z.infer<typeof VerdictStateSchema>;

export const VerdictChatStatusSchema = z.enum(VERDICT_CHAT_STATUSES);
export type VerdictChatStatus = z.infer<typeof VerdictChatStatusSchema>;

export const VerdictActionKindSchema = z.enum(VERDICT_ACTION_KINDS);
export type VerdictActionKind = z.infer<typeof VerdictActionKindSchema>;

export const VerdictActionStateSchema = z.enum(VERDICT_ACTION_STATES);
export type VerdictActionState = z.infer<typeof VerdictActionStateSchema>;

const VerdictNameSchema = z.string().trim().min(1).max(LIMITS.maxNameLength);

/**
 * One chat a verdict watches. A chat is followed by its Claude session: a follow-up run that resumes
 * it (`resumedSessionId`) becomes the chat's `agentRunId`, so the chat counts as running again.
 */
export const VerdictChatSchema = z.object({
  /** Latest run of the chat. */
  agentRunId: AgentRunIdSchema,
  sessionId: z.string().nullable(),
  projectId: ProjectIdSchema.nullable(),
  /** The chat's first prompt, flattened and shortened. */
  title: z.string(),
  status: VerdictChatStatusSchema,
  /** What Claude asks for while `attention`, else the run's result or error snippet; null when none. */
  detail: z.string().nullable(),
  updatedAt: TimestampSchema,
});
export type VerdictChat = z.infer<typeof VerdictChatSchema>;

/** When to send an inbox item (and so a push to the phone and a desktop notification). */
export const VerdictNotifySchema = z.object({
  /** A chat became blocked on the user. */
  attention: z.boolean().default(true),
  /** A chat's run failed. */
  failure: z.boolean().default(true),
  /** Every single chat that finishes. */
  eachFinished: z.boolean().default(false),
  /** All chats finished (before the actions run) and again when the actions are done. */
  allFinished: z.boolean().default(true),
});
export type VerdictNotify = z.infer<typeof VerdictNotifySchema>;

/** Only the flags given; the others keep their current (or default) value. */
const VerdictNotifyPatchSchema = z
  .object({ attention: z.boolean(), failure: z.boolean(), eachFinished: z.boolean(), allFinished: z.boolean() })
  .partial();

const actionProjectId = ProjectIdSchema.nullable().optional();

/** Something to do once every watched chat finished. `projectId` omitted: the project shared by the chats. */
export const VerdictActionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("prompt"),
      projectId: actionProjectId,
      prompt: z.string().trim().min(1).max(LIMITS.maxPromptLength),
      mode: AgentRunModeSchema.optional(),
      ...agentRunChoiceFields,
    })
    .refine(modelFitsAgent, MODEL_ISSUE)
    .refine(effortFitsAgent, EFFORT_ISSUE),
  z.object({
    kind: z.literal("git"),
    projectId: actionProjectId,
    action: ProjectGitActionSchema,
    /** Needed for `commit`; omitted: a message summarising the chats' prompts. */
    message: z.string().trim().max(2000).optional(),
  }),
  z.object({
    kind: z.literal("build"),
    projectId: actionProjectId,
    target: BuildTargetSchema,
    profile: BuildProfileSchema.optional(),
  }),
  z.object({
    kind: z.literal("command"),
    projectId: actionProjectId,
    /** Run with `bash -lc` in the project directory, e.g. `bun run electron:dist`. */
    command: z.string().trim().min(1).max(LIMITS.maxCommandLength),
  }),
]);
export type VerdictAction = z.infer<typeof VerdictActionSchema>;

/** The actions with the prompt at `index` run by `choice`. */
export function withActionChoice(actions: readonly VerdictAction[], index: number, choice: AgentRunChoice): VerdictAction[] {
  return actions.map((action, at) => {
    if (at !== index || action.kind !== "prompt") return action;
    const { agent: _agent, providerId: _providerId, model: _model, effort: _effort, ...prompt } = action;
    return { ...prompt, ...agentRunChoice(choice) };
  });
}

export const VerdictActionResultSchema = z.object({
  state: VerdictActionStateSchema,
  /** Output tail, the new run's result, or the error. */
  detail: z.string().nullable(),
  /** Agent run, build or process the action started. */
  refId: z.string().nullable(),
  startedAt: TimestampSchema.nullable(),
  endedAt: TimestampSchema.nullable(),
});
export type VerdictActionResult = z.infer<typeof VerdictActionResultSchema>;

/**
 * A monitor over a set of chats: notifies on the chosen conditions and, once every chat finished,
 * runs `actions` in order (an action that fails skips the rest).
 */
export const VerdictSchema = z.object({
  id: VerdictIdSchema,
  name: z.string(),
  chats: z.array(VerdictChatSchema),
  notify: VerdictNotifySchema,
  actions: z.array(VerdictActionSchema),
  /** Same length as `actions`. */
  actionResults: z.array(VerdictActionResultSchema),
  /** Run the actions only when no chat failed or was cancelled; otherwise the verdict ends `failed`. */
  requireSuccess: z.boolean(),
  state: VerdictStateSchema,
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  completedAt: TimestampSchema.nullable(),
});
export type Verdict = z.infer<typeof VerdictSchema>;

export const VerdictListSchema = z.array(VerdictSchema);

export const CreateVerdictSchema = z.object({
  /** Omitted: "<n> chats" or the shared project's name. */
  name: VerdictNameSchema.optional(),
  /** Any run of each chat; the controller follows its session. */
  agentRunIds: z.array(AgentRunIdSchema).min(1).max(LIMITS.maxVerdictChats),
  notify: VerdictNotifyPatchSchema.optional(),
  actions: z.array(VerdictActionSchema).max(LIMITS.maxVerdictActions).optional(),
  requireSuccess: z.boolean().optional(),
});
export type CreateVerdict = z.infer<typeof CreateVerdictSchema>;

/** Only while `watching`; at least one field. */
export const UpdateVerdictSchema = z
  .object({
    name: VerdictNameSchema,
    agentRunIds: z.array(AgentRunIdSchema).min(1).max(LIMITS.maxVerdictChats),
    notify: VerdictNotifyPatchSchema,
    actions: z.array(VerdictActionSchema).max(LIMITS.maxVerdictActions),
    requireSuccess: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");
export type UpdateVerdict = z.infer<typeof UpdateVerdictSchema>;

export const VerdictQuerySchema = z.object({
  /** `1`/`true`: only `watching` and `acting` verdicts. */
  active: z.enum(["1", "0", "true", "false"]).optional(),
});
export type VerdictQuery = z.infer<typeof VerdictQuerySchema>;
