import { z } from "zod";
import { ENV_NAME_PATTERN, LIMITS, PROJECT_ID_PATTERN, PROVIDER_ID_PATTERN, STOP_SIGNALS } from "../constants";
import { idPattern } from "../ids";

export const TimestampSchema = z.iso.datetime({ offset: true });
export type Timestamp = z.infer<typeof TimestampSchema>;

export const ProjectIdSchema = z.string().trim().toLowerCase().regex(PROJECT_ID_PATTERN, "Invalid project id");
export type ProjectId = z.infer<typeof ProjectIdSchema>;

export const ProcessIdSchema = z.string().regex(idPattern("process"), "Invalid process id");
export const TerminalIdSchema = z.string().regex(idPattern("terminal"), "Invalid terminal id");
export const BuildIdSchema = z.string().regex(idPattern("build"), "Invalid build id");
export const ArtifactIdSchema = z.string().regex(idPattern("artifact"), "Invalid artifact id");
export const AgentRunIdSchema = z.string().regex(idPattern("agentRun"), "Invalid agent run id");
export const UploadIdSchema = z.string().regex(idPattern("upload"), "Invalid upload id");
export const InboxIdSchema = z.string().regex(idPattern("inbox"), "Invalid inbox id");
export const SyncRequestIdSchema = z.string().regex(idPattern("sync"), "Invalid sync request id");
export const AppRunIdSchema = z.string().regex(idPattern("appRun"), "Invalid app run id");
export const AdbStreamIdSchema = z.string().regex(idPattern("adbStream"), "Invalid adb stream id");
export const IosStreamIdSchema = z.string().regex(idPattern("iosStream"), "Invalid iOS stream id");
export const IosInstallIdSchema = z.string().regex(idPattern("iosInstall"), "Invalid iOS install id");
export const DeployIdSchema = z.string().regex(idPattern("deploy"), "Invalid deploy id");
export const IssueIdSchema = z.string().regex(idPattern("issue"), "Invalid issue id");
export const IssueCommentIdSchema = z.string().regex(idPattern("issueComment"), "Invalid issue comment id");
export const BrainContextIdSchema = z.string().regex(idPattern("brainContext"), "Invalid brain context id");
export const VerdictIdSchema = z.string().regex(idPattern("verdict"), "Invalid verdict id");

/** A built-in provider's id is its agent kind; added ones have a slug of their own, e.g. `codex-work`. */
export const ProviderIdSchema = z.string().trim().regex(PROVIDER_ID_PATTERN, "Must be a provider id (lowercase letters, digits or '-', starting with a letter)");
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const PortSchema = z.int().min(1).max(65535);
export const ByteCountSchema = z.int().nonnegative();
export const ExitCodeSchema = z.int().nullable();
export const SequenceSchema = z.int().nonnegative();
export const PidSchema = z.int().positive().nullable();
export const NameSchema = z.string().trim().min(1).max(LIMITS.maxNameLength);
export const EnvSchema = z.record(z.string().regex(ENV_NAME_PATTERN, "Invalid environment variable name"), z.string());

export const StopSignalSchema = z.enum(STOP_SIGNALS);
/** Query of stop routes (`DELETE …?signal=SIGKILL`); a missing `signal` means `SIGTERM`. */
export const StopSignalQuerySchema = z.object({ signal: StopSignalSchema.optional() });
export type StopSignalQuery = z.infer<typeof StopSignalQuerySchema>;

export const AccentColorSchema = z.string().trim().toLowerCase().regex(/^#[0-9a-f]{6}$/, "Must be a color such as #7c5cff");
