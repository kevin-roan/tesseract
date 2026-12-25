import { z } from "zod";
import { BUILD_TARGETS, FRAMEWORKS, GIT_REF_PATTERN, GIT_URL_PATTERN, PACKAGE_MANAGERS, PROJECT_KINDS, PROJECT_SOURCES } from "../constants";
import { projectIdFromName } from "../ids";
import { ProjectRuntimeSchema } from "./system";
import { AccentColorSchema, NameSchema, ProcessIdSchema, ProjectIdSchema, TimestampSchema } from "./primitives";

export const FrameworkSchema = z.enum(FRAMEWORKS);
export type Framework = z.infer<typeof FrameworkSchema>;

/** Kinds a newer controller adds read as `unknown`. */
export const ProjectKindSchema = z.enum(PROJECT_KINDS).catch("unknown");
export type ProjectKind = z.infer<typeof ProjectKindSchema>;

export const ProjectSourceSchema = z.enum(PROJECT_SOURCES);
export type ProjectSource = z.infer<typeof ProjectSourceSchema>;

export const PackageManagerSchema = z.enum(PACKAGE_MANAGERS);
export type PackageManager = z.infer<typeof PackageManagerSchema>;

export const BuildTargetSchema = z.enum(BUILD_TARGETS);
export type BuildTarget = z.infer<typeof BuildTargetSchema>;

export const GitCommitRefSchema = z.object({
  sha: z.string().min(1),
  subject: z.string(),
  date: TimestampSchema,
});
export type GitCommitRef = z.infer<typeof GitCommitRefSchema>;

export const GitSummarySchema = z.object({
  branch: z.string().nullable(),
  dirty: z.boolean(),
  ahead: z.int().nonnegative(),
  behind: z.int().nonnegative(),
  lastCommit: GitCommitRefSchema.nullable(),
});
export type GitSummary = z.infer<typeof GitSummarySchema>;

export const ProjectSchema = z.object({
  id: ProjectIdSchema,
  name: z.string(),
  path: z.string(),
  framework: FrameworkSchema,
  packageManager: PackageManagerSchema.nullable(),
  scripts: z.array(z.string()),
  /** False when package.json declares dependencies but `node_modules` is missing; null when there is nothing to install. Older controllers omit it. */
  dependenciesInstalled: z.boolean().nullable().default(null),
  buildTargets: z.array(BuildTargetSchema),
  git: GitSummarySchema.nullable(),
  /** Controllers older than confidential projects omit it. */
  confidential: z.boolean().default(false),
  /** Claude account pinned to the project; null follows the default. Older controllers omit it. */
  claudeAccountId: z.string().nullable().default(null),
  /** `host`: a direct access project; the agent edits the host repository at `path` directly. Older controllers omit it. */
  runtime: ProjectRuntimeSchema.default("sandbox"),
  /** What the project is (`bun`, `rust`, `go`, … beyond `framework`). Older controllers omit it. */
  kind: ProjectKindSchema.optional(),
  /** `claude`: linked automatically from a Claude Code chat (host runtime); `user`: added by hand. Older controllers omit it. */
  source: ProjectSourceSchema.optional(),
  /** Left out of the apps' project lists unless asked for. Older controllers omit it. */
  hidden: z.boolean().optional(),
  /** User-chosen hex color (#rrggbb); null falls back to the automatic tint. Older controllers omit it. */
  color: AccentColorSchema.nullable().optional(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const GitFileStatusSchema = z.object({
  path: z.string(),
  index: z.string(),
  worktree: z.string(),
});
export type GitFileStatus = z.infer<typeof GitFileStatusSchema>;

export const GitCommitSchema = z.object({
  sha: z.string().min(1),
  subject: z.string(),
  author: z.string(),
  date: TimestampSchema,
});
export type GitCommit = z.infer<typeof GitCommitSchema>;

export const GitDetailsSchema = z.object({
  branch: z.string().nullable(),
  ahead: z.int().nonnegative(),
  behind: z.int().nonnegative(),
  files: z.array(GitFileStatusSchema),
  log: z.array(GitCommitSchema),
});
export type GitDetails = z.infer<typeof GitDetailsSchema>;

/** `GET /v1/projects/:id/git/diff`: every uncommitted change (tracked and untracked) as one unified patch, `git diff` style. */
export const GitDiffSchema = z.object({
  patch: z.string(),
  /** The patch was cut at the size limit; some files are missing or cut short. */
  truncated: z.boolean(),
});
export type GitDiff = z.infer<typeof GitDiffSchema>;

export const PROJECT_GIT_ACTIONS = ["pull", "push", "commit"] as const;
export const ProjectGitActionSchema = z.enum(PROJECT_GIT_ACTIONS);
export type ProjectGitAction = z.infer<typeof ProjectGitActionSchema>;

/** `POST /v1/projects/:id/git`: `pull` is `--ff-only`; `commit` stages every change and needs `message`. */
export const RunProjectGitSchema = z
  .object({ action: ProjectGitActionSchema, message: z.string().trim().max(2000).optional() })
  .refine((body) => body.action !== "commit" || Boolean(body.message), { message: "A commit needs a message", path: ["message"] });
export type RunProjectGit = z.infer<typeof RunProjectGitSchema>;

export const ProjectGitResultSchema = z.object({ action: ProjectGitActionSchema, output: z.string() });
export type ProjectGitResult = z.infer<typeof ProjectGitResultSchema>;

/** Absolute path on the host; containment in the home is checked by the controller. */
export const AbsoluteHostPathSchema = z.string().max(4096).regex(/^\/[^\0]*$/, "The path must be absolute");

/** `name` becomes the project directory via `projectIdFromName`; the schema rejects names that yield no valid id. */
export const CreateProjectSchema = z.object({
  name: NameSchema.refine((name) => projectIdFromName(name) !== null, "Name must contain letters or digits"),
  gitUrl: z.string().trim().max(2048).regex(GIT_URL_PATTERN, "Unsupported git URL").optional(),
  branch: z.string().trim().regex(GIT_REF_PATTERN, "Invalid branch name").optional(),
  confidential: z.boolean().optional(),
  /** `host` runtime only: an existing directory inside the user's home, linked in place instead of created or cloned. */
  path: AbsoluteHostPathSchema.optional(),
}).refine((body) => body.path === undefined || (body.gitUrl === undefined && body.branch === undefined), {
  message: "Pass either path or gitUrl, not both",
  path: ["path"],
});
export type CreateProject = z.infer<typeof CreateProjectSchema>;

/** `name: null` drops the custom name, so the project falls back to its package.json name or id. */
export const RenameProjectSchema = z.object({ name: NameSchema.nullable() });
export type RenameProject = z.infer<typeof RenameProjectSchema>;

export const SetProjectHiddenSchema = z.object({ hidden: z.boolean() });
export type SetProjectHidden = z.infer<typeof SetProjectHiddenSchema>;

/** `color: null` clears the custom color, so the project falls back to its automatic tint. */
export const SetProjectColorSchema = z.object({ color: AccentColorSchema.nullable() });
export type SetProjectColor = z.infer<typeof SetProjectColorSchema>;

export const CreateProjectResponseSchema = z.object({
  project: ProjectSchema,
  processId: ProcessIdSchema.optional(),
});
export type CreateProjectResponse = z.infer<typeof CreateProjectResponseSchema>;

/** `trashPath`: where the sandbox copy was moved (`DELETE /v1/projects/:id`); on the `host` runtime, the repository whose link was removed. */
export const DeletedProjectSchema = z.object({
  id: ProjectIdSchema,
  trashPath: z.string(),
});
export type DeletedProject = z.infer<typeof DeletedProjectSchema>;
