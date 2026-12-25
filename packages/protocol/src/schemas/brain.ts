import { z } from "zod";
import { AGENT_SESSION_ID_PATTERN, BRAIN_CONTEXT_STATES, LIMITS } from "../constants";
import { AgentRunIdSchema, BrainContextIdSchema, ProjectIdSchema, TimestampSchema } from "./primitives";

export const BrainContextStateSchema = z.enum(BRAIN_CONTEXT_STATES);
export type BrainContextState = z.infer<typeof BrainContextStateSchema>;

const BrainTitleSchema = z.string().trim().min(1).max(LIMITS.maxNameLength);
const BrainContentSchema = z.string().trim().min(1).max(LIMITS.maxBrainContentLength);

/** Notes about a piece of work that chats can start from. */
export const BrainContextSchema = z.object({
  id: BrainContextIdSchema,
  /** Null for a context that belongs to no project. */
  projectId: ProjectIdSchema.nullable(),
  title: z.string(),
  /** One line on what the context covers; empty while the first version is written. */
  summary: z.string(),
  /** `writing` while an agent summarizes a chat into it, also when it replaces an earlier version; `failed` only when there is no version to use. */
  state: BrainContextStateSchema,
  /** Why the last summary failed; a context that had an earlier version keeps it and stays `ready`. */
  error: z.string().nullable(),
  /** Length of the text; 0 until there is one. */
  characters: z.int().nonnegative(),
  /** Chat it was last written from; null for one written by hand. */
  sourceSessionId: z.string().nullable(),
  sourceRunId: AgentRunIdSchema.nullable(),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
});
export type BrainContext = z.infer<typeof BrainContextSchema>;
export const BrainContextListSchema = z.array(BrainContextSchema);

export const BrainContextDetailSchema = BrainContextSchema.extend({
  /** Markdown. */
  content: z.string(),
  /** The text file on the controller's machine. */
  path: z.string(),
});
export type BrainContextDetail = z.infer<typeof BrainContextDetailSchema>;

/** The chat to summarize, by any of its runs or by its session. */
export const BrainSourceSchema = z.union([
  z.strictObject({ runId: AgentRunIdSchema }),
  z.strictObject({ sessionId: z.string().trim().regex(AGENT_SESSION_ID_PATTERN, "Must be a session id") }),
]);
export type BrainSource = z.infer<typeof BrainSourceSchema>;

/** Either summarizes a chat (`from`) in the background, under its project, or saves a text as it is. */
export const CreateBrainContextSchema = z.union([
  z.strictObject({ from: BrainSourceSchema, title: BrainTitleSchema.optional() }),
  z.strictObject({ title: BrainTitleSchema, content: BrainContentSchema, projectId: ProjectIdSchema.nullable().optional() }),
]);
export type CreateBrainContext = z.infer<typeof CreateBrainContextSchema>;

export const UpdateBrainContextSchema = z
  .object({ title: BrainTitleSchema, content: BrainContentSchema, projectId: ProjectIdSchema.nullable() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");
export type UpdateBrainContext = z.infer<typeof UpdateBrainContextSchema>;

/** Works what a chat did into the context; without `from`, the chat it was last written from. */
export const RefreshBrainContextSchema = z.object({ from: BrainSourceSchema.optional() });
export type RefreshBrainContext = z.infer<typeof RefreshBrainContextSchema>;

export const BrainContextQuerySchema = z.object({ projectId: ProjectIdSchema.optional() });
export type BrainContextQuery = z.infer<typeof BrainContextQuerySchema>;
