import { z } from "zod";
import { ISSUE_ASSIGNEES, ISSUE_COMMENT_AUTHORS, ISSUE_NO_PROJECT, ISSUE_PRIORITIES, ISSUE_STATUSES, LIMITS } from "../constants";
import { AgentEffortSchema, AgentKindSchema, AgentModelSchema, AgentRunChoiceSchema, AgentRunModeSchema, AgentRunStateSchema, EFFORT_ISSUE, effortFitsAgent, MODEL_ISSUE, modelFitsAgent } from "./agent";
import { AgentRunIdSchema, IssueCommentIdSchema, IssueIdSchema, ProjectIdSchema, ProviderIdSchema, TimestampSchema } from "./primitives";

export const IssueStatusSchema = z.enum(ISSUE_STATUSES);
export type IssueStatus = z.infer<typeof IssueStatusSchema>;

export const IssuePrioritySchema = z.enum(ISSUE_PRIORITIES);
export type IssuePriority = z.infer<typeof IssuePrioritySchema>;

export const IssueAssigneeSchema = z.enum(ISSUE_ASSIGNEES);
export type IssueAssignee = z.infer<typeof IssueAssigneeSchema>;

export const IssueCommentAuthorSchema = z.enum(ISSUE_COMMENT_AUTHORS);
export type IssueCommentAuthor = z.infer<typeof IssueCommentAuthorSchema>;

const IssueTitleSchema = z.string().trim().min(1).max(LIMITS.maxIssueTitleLength);
const IssueDescriptionSchema = z.string().max(LIMITS.maxIssueDescriptionLength);
const IssueLabelsSchema = z
  .array(z.string().trim().min(1).max(LIMITS.maxIssueLabelLength))
  .max(LIMITS.maxIssueLabels)
  .transform((labels) => [...new Set(labels)]);
const IssueAssigneeNameSchema = z.string().trim().min(1).max(LIMITS.maxIssueAssigneeNameLength);

const PERSON_NEEDS_NAME = "assigneeName is required when the assignee is person";
const updateHasName = (value: { assignee?: IssueAssignee | null; assigneeName?: string | null }) => value.assignee !== "person" || value.assigneeName !== null;

/** A unit of work, in a project or on its own, Linear style. Assigning it to `claude` makes the controller work on it. */
export const IssueSchema = z.object({
  id: IssueIdSchema,
  /** Null: the issue belongs to no project. */
  projectId: ProjectIdSchema.nullable(),
  /** Sequence number per project (project-less issues share their own), shown by `issueIdentifier`. */
  number: z.int().positive(),
  title: z.string(),
  /** Markdown. */
  description: z.string(),
  status: IssueStatusSchema,
  priority: IssuePrioritySchema,
  assignee: IssueAssigneeSchema.nullable(),
  /** Who the issue is assigned to when `assignee` is `person`; null otherwise. */
  assigneeName: z.string().nullable().default(null),
  /** What runs the issue; null uses the default provider. */
  runWith: AgentRunChoiceSchema.nullable().default(null),
  labels: z.array(z.string()),
  /** Position inside its status column; lower first. */
  sortOrder: z.number(),
  /** Latest agent run dispatched for this issue. */
  agentRunId: AgentRunIdSchema.nullable(),
  /** State of that run; null without one. */
  agentState: AgentRunStateSchema.nullable(),
  /** Claude session of the latest run; follow-up comments resume it. */
  sessionId: z.string().nullable(),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  /** Set when the issue moved to `done` or `canceled`; cleared when reopened. */
  completedAt: TimestampSchema.nullable(),
  /** Set when the issue was archived: hidden from the board and lists but kept with its history; null while active. */
  archivedAt: TimestampSchema.nullable().default(null),
});
export type Issue = z.infer<typeof IssueSchema>;

export const IssueListSchema = z.array(IssueSchema);

/** `<PROJECT-ID uppercased>-<number>` for a project's issue, `ISSUE-<number>` without a project. */
export function issueIdentifier(issue: Pick<Issue, "projectId" | "number">, project?: { id: string } | null): string {
  const projectId = project?.id ?? issue.projectId;
  return `${projectId === null ? "ISSUE" : projectId.toUpperCase()}-${issue.number}`;
}

export const IssueCommentSchema = z.object({
  id: IssueCommentIdSchema,
  issueId: IssueIdSchema,
  author: IssueCommentAuthorSchema,
  /** Markdown. */
  body: z.string(),
  /** Run that wrote this comment (Claude's result or a system note about it). */
  agentRunId: AgentRunIdSchema.nullable(),
  createdAt: TimestampSchema,
});
export type IssueComment = z.infer<typeof IssueCommentSchema>;

/** `GET /v1/issues/:id`: the issue with its activity, oldest comment first. */
export const IssueDetailSchema = IssueSchema.extend({ comments: z.array(IssueCommentSchema) });
export type IssueDetail = z.infer<typeof IssueDetailSchema>;

export const IssueQuerySchema = z.object({
  /** A project id, or `none` for the issues without a project; omitted lists every issue. */
  projectId: z.union([z.literal(ISSUE_NO_PROJECT), ProjectIdSchema]).optional(),
  status: IssueStatusSchema.optional(),
  assignee: IssueAssigneeSchema.optional(),
  /** Truthy lists only the archived issues; omitted lists only the active ones. */
  archived: z
    .enum(["1", "0", "true", "false"])
    .transform((flag) => flag === "1" || flag === "true")
    .optional(),
});
export type IssueQuery = z.infer<typeof IssueQuerySchema>;

const CreateIssueFieldsSchema = z.object({
  title: IssueTitleSchema,
  description: IssueDescriptionSchema.optional(),
  status: IssueStatusSchema.optional(),
  priority: IssuePrioritySchema.optional(),
  assignee: IssueAssigneeSchema.nullable().optional(),
  /** Required when `assignee` is `person`; ignored otherwise. */
  assigneeName: IssueAssigneeNameSchema.nullable().optional(),
  labels: IssueLabelsSchema.optional(),
  runWith: AgentRunChoiceSchema.nullable().optional(),
});
const createHasName = (value: { assignee?: IssueAssignee | null; assigneeName?: string | null }) =>
  value.assignee !== "person" || (value.assigneeName !== null && value.assigneeName !== undefined);

/** `POST /v1/projects/:id/issues`. */
export const CreateIssueSchema = CreateIssueFieldsSchema.refine(createHasName, { message: PERSON_NEEDS_NAME, path: ["assigneeName"] });
export type CreateIssue = z.input<typeof CreateIssueSchema>;

/** `POST /v1/issues`: `projectId` null or omitted creates an issue without a project. */
export const NewIssueSchema = CreateIssueFieldsSchema.extend({ projectId: ProjectIdSchema.nullable().optional() }).refine(createHasName, {
  message: PERSON_NEEDS_NAME,
  path: ["assigneeName"],
});
export type NewIssue = z.input<typeof NewIssueSchema>;

/** `PATCH /v1/issues/:id`: only the given fields change. */
export const UpdateIssueSchema = z
  .object({
    title: IssueTitleSchema,
    description: IssueDescriptionSchema,
    status: IssueStatusSchema,
    priority: IssuePrioritySchema,
    assignee: IssueAssigneeSchema.nullable(),
    /** Kept from the issue when omitted while the assignee stays `person`. */
    assigneeName: IssueAssigneeNameSchema.nullable(),
    labels: IssueLabelsSchema,
    /** Used by the issue's next run; null goes back to the default provider. */
    runWith: AgentRunChoiceSchema.nullable(),
    sortOrder: z.number().finite(),
    /** Moves the issue to another project (null: no project); it gets the next number there. */
    projectId: ProjectIdSchema.nullable(),
    /** Archives (true) or restores (false) the issue; archiving keeps it and its activity. */
    archived: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "At least one field is required")
  .refine(updateHasName, { message: PERSON_NEEDS_NAME, path: ["assigneeName"] });
export type UpdateIssue = z.input<typeof UpdateIssueSchema>;

export const CreateIssueCommentSchema = z.object({
  body: z.string().trim().min(1).max(LIMITS.maxIssueCommentLength),
  /** Only the in-sandbox CLI (`tesseract-controller issue comment`) posts as `claude`. */
  author: z.enum(["me", "claude"]).optional(),
});
export type CreateIssueComment = z.input<typeof CreateIssueCommentSchema>;

/** `POST /v1/issues/:id/dispatch`: start (or restart) Claude on the issue now. */
export const DispatchIssueSchema = z.object({
  /** A choice is kept as the issue's `runWith`. Without an agent, provider or model the issue's own one is used. */
  agent: AgentKindSchema.optional(),
  providerId: ProviderIdSchema.optional(),
  mode: AgentRunModeSchema.optional(),
  model: AgentModelSchema.optional(),
  effort: AgentEffortSchema.optional(),
  /** Extra instructions appended to the issue prompt. */
  note: z.string().trim().min(1).max(LIMITS.maxIssueCommentLength).optional(),
}).refine(modelFitsAgent, MODEL_ISSUE).refine(effortFitsAgent, EFFORT_ISSUE);
export type DispatchIssue = z.input<typeof DispatchIssueSchema>;
