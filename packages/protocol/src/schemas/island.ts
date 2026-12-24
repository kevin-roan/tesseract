import { z } from "zod";
import { TimestampSchema } from "./primitives";

const CountSchema = z.int().nonnegative();

export const ISLAND_RUN_STATES = ["running", "completed", "failed", "cancelled"] as const;
export const IslandRunStateSchema = z.enum(ISLAND_RUN_STATES);
export type IslandRunState = z.infer<typeof IslandRunStateSchema>;

/** A question one tap can answer; `options` are the exact labels to send back. */
export const IslandQuestionSchema = z.object({ id: z.string(), text: z.string(), options: z.array(z.string()) });
export type IslandQuestion = z.infer<typeof IslandQuestionSchema>;

export const IslandRunSchema = z.object({
  id: z.string(),
  /** First line of the prompt, at most 60 characters. */
  title: z.string(),
  project: z.string().nullable(),
  state: IslandRunStateSchema,
  startedAt: TimestampSchema,
  tokens: CountSchema.nullable(),
  /** The run waits for the user to answer a question. */
  waiting: z.boolean().optional(),
  /** Start of the agent's latest reply, one line, at most 140 characters. */
  reply: z.string().nullable().optional(),
  /** The pending question when a single tap can answer it; anything richer is answered in the chat. */
  question: IslandQuestionSchema.nullable().optional(),
  /** Tool calls so far; left out before the first one. */
  steps: CountSchema.optional(),
  /** What the agent is doing now, e.g. "Editing index.ts"; left out once it has written text after its last tool call. */
  step: z.string().optional(),
});
export type IslandRun = z.infer<typeof IslandRunSchema>;

export const IslandCommandSchema = z.object({
  id: z.string(),
  label: z.string(),
  project: z.string().nullable(),
  state: z.string(),
});
export type IslandCommand = z.infer<typeof IslandCommandSchema>;

export const IslandUsageSchema = z.object({
  todayTokens: CountSchema,
  weekTokens: CountSchema,
  runsToday: CountSchema,
  messagesToday: CountSchema,
});
export type IslandUsage = z.infer<typeof IslandUsageSchema>;

/** Everything the Live Activity (iOS) or ongoing notification (Android) renders; the `content-state` of every ActivityKit push. */
export const IslandStateSchema = z.object({
  sandboxId: z.string(),
  sandboxName: z.string(),
  runs: z.array(IslandRunSchema),
  commands: z.array(IslandCommandSchema),
  usage: IslandUsageSchema,
  updatedAt: TimestampSchema,
});
export type IslandState = z.infer<typeof IslandStateSchema>;
