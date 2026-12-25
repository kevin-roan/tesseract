import type { Database } from "bun:sqlite";
import { LIMITS } from "@tesseract/protocol";
import { DeviceClaims, type DeviceClaimsOptions } from "../auth/device-claims";
import { TicketStore } from "../auth/tickets";
import { mirrorTokenToFile, resolveToken, type TokenSource } from "../auth/token";
import { ensureDirectories, localApiUrl, type Config } from "../config";
import { EventHub } from "../core/events";
import { LogStore } from "../core/log-store";
import { createLogger, type Logger } from "../core/logger";
import { realpathOrNull } from "../core/paths";
import { nowIso } from "../core/time";
import { openDatabase } from "../db/database";
import { SqliteDeviceTokenStore } from "../db/device-tokens";
import { Repositories } from "../db/repositories";
import { VERSION } from "../version";
import { AgentRunService } from "./agent-runs";
import { AndroidLinkService, type AndroidLinkOptions } from "./android-link";
import { IosLinkService, type IosLinkOptions } from "./ios-link";
import { AppRunService, type AppRunOptions } from "./app-runs";
import { ArtifactService } from "./artifacts";
import { AutoProjectService, type AutoProjectOptions } from "./auto-projects";
import { BuildOutputService } from "./build-outputs";
import { BrowserService } from "./browser";
import { BrainService } from "./brain";
import { BuildService } from "./builds";
import { ClaudeAccountService } from "./claude-accounts";
import { ClaudeLimitsService } from "./claude-limits";
import { ClaudeAuthService } from "./claude-auth";
import { ClaudeCommandService, type ClaudeCommandOptions } from "./claude-commands";
import { OpencodeModelService } from "./opencode";
import { ClaudeHookService } from "./claude-hooks";
import { readAgentContext } from "./context";
import { DeployService, type DeployOptions } from "./deploys";
import { DisplayService } from "./display";
import { HostFolderService } from "./host-folders";
import { GitService } from "./git";
import { IdentityService, type IdentityOptions } from "./identity";
import { InboxService } from "./inbox";
import { IssueService } from "./issues";
import { LiveActivityService, type LiveActivityOptions } from "./live-activity";
import { PortService } from "./ports";
import { ProcessService } from "./processes";
import { ProjectLinkWatcher } from "./project-link-watch";
import { ProjectService } from "./projects";
import { ProviderService } from "./providers";
import { PushService, type PushOptions } from "./push";
import { RuntimeMirror } from "./runtime-mirror";
import { SandboxRuntimeService, type SandboxRuntimeOptions } from "./sandbox-runtime";
import { StatusService } from "./status";
import { SyncBackService, type SyncBackOptions } from "./sync-back";
import { SyncWatcher, type SyncWatchOptions } from "./sync-watch";
import { ReceivedFileService } from "./received-files";
import { TaildropService, type TaildropOptions } from "./taildrop";
import { ProjectFileService } from "./project-files";
import { TerminalService } from "./terminals";
import { defaultProbes, ToolService, type ToolProbe } from "./tools";
import { TranscriptionService, type TranscriptionOptions } from "./transcriptions";
import { SpeechScriptService } from "./speech-scripts";
import { TtsService, type TtsOptions } from "./tts";
import { UploadService } from "./uploads";
import { SessionService } from "./sessions";
import { UsageService } from "./usage";
import { VerdictService } from "./verdicts";
import { VncSessionRegistry } from "./vnc-bridge";

export type ServiceOptions = {
  logger?: Logger;
  ticketTtlMs?: number;
  stopGraceMs?: number;
  runtimeDebounceMs?: number;
  toolProbes?: ToolProbe[];
  identity?: IdentityOptions;
  taildrop?: TaildropOptions;
  transcription?: TranscriptionOptions;
  tts?: TtsOptions;
  push?: PushOptions;
  liveActivity?: LiveActivityOptions;
  syncBack?: SyncBackOptions;
  syncWatch?: SyncWatchOptions;
  deploys?: DeployOptions;
  appRuns?: AppRunOptions;
  androidLink?: AndroidLinkOptions;
  iosLink?: IosLinkOptions;
  sandboxRuntime?: SandboxRuntimeOptions;
  claudeCommands?: ClaudeCommandOptions;
  claims?: DeviceClaimsOptions;
  autoProjects?: AutoProjectOptions;
};

export type Services = {
  config: Config;
  logger: Logger;
  version: string;
  token: string;
  tokenSource: TokenSource;
  hub: EventHub;
  db: Database;
  repos: Repositories;
  logs: LogStore;
  tickets: TicketStore;
  claims: DeviceClaims;
  tools: ToolService;
  processes: ProcessService;
  projects: ProjectService;
  autoProjects: AutoProjectService;
  syncBack: SyncBackService;
  deploys: DeployService;
  terminals: TerminalService;
  artifacts: ArtifactService;
  buildOutputs: BuildOutputService;
  receivedFiles: ReceivedFileService;
  projectFiles: ProjectFileService;
  builds: BuildService;
  display: DisplayService;
  hostFolders: HostFolderService;
  browser: BrowserService;
  agentRuns: AgentRunService;
  issues: IssueService;
  verdicts: VerdictService;
  brain: BrainService;
  status: StatusService;
  identity: IdentityService;
  taildrop: TaildropService;
  claudeAuth: ClaudeAuthService;
  claudeAccounts: ClaudeAccountService;
  claudeLimits: ClaudeLimitsService;
  claudeCommands: ClaudeCommandService;
  opencodeModels: OpencodeModelService;
  providers: ProviderService;
  inbox: InboxService;
  push: PushService;
  liveActivity: LiveActivityService;
  claudeHooks: ClaudeHookService;
  ports: PortService;
  android: AndroidLinkService;
  ios: IosLinkService;
  appRuns: AppRunService;
  usage: UsageService;
  sessions: SessionService;
  uploads: UploadService;
  transcriptions: TranscriptionService;
  tts: TtsService;
  speechScripts: SpeechScriptService;
  runtime: RuntimeMirror;
  vncSessions: VncSessionRegistry;
  sandboxRuntime: SandboxRuntimeService;
  context: () => ReturnType<typeof readAgentContext>;
  close: () => Promise<void>;
};

export function createServices(config: Config, options: ServiceOptions = {}): Services {
  const logger = options.logger ?? createLogger(config.logLevel);
  ensureDirectories(config);
  const resolved = resolveToken(config, { create: true });
  if (!resolved) throw new Error("No controller token available");
  if (resolved.source === "generated") logger.info("generated a new API token", { file: config.tokenFile });
  if (resolved.source === "env") {
    try {
      if (mirrorTokenToFile(config, resolved.token)) logger.info("stored TESSERACT_TOKEN in the token file", { file: config.tokenFile });
    } catch (error) {
      logger.warn("could not store TESSERACT_TOKEN in the token file; in-sandbox CLI calls need it", { file: config.tokenFile, error });
    }
  }

  const db = openDatabase(config.dbPath);
  const repos = new Repositories(db);
  const recovered = repos.recoverAfterRestart(nowIso());
  if (recovered.processes + recovered.terminals + recovered.builds + recovered.agentRuns > 0) {
    logger.info("marked work from the previous run as ended", recovered);
  }

  const claims = new DeviceClaims(
    config.account,
    config.runtime === "host" ? "host-workspace" : "sandbox",
    config.runtime === "host" ? `${config.sandboxId} (host)` : config.sandboxId,
    new SqliteDeviceTokenStore(db),
    logger.child("claims"),
    config.tailnet,
    options.claims,
  );
  void claims.start();

  const stopGraceMs = options.stopGraceMs ?? LIMITS.processStopGraceMs;
  const hub = new EventHub(logger.child("events"));
  const logs = new LogStore(config.logsDir, logger.child("logs"));
  const tools = new ToolService(options.toolProbes ?? defaultProbes(config.claudeBin));
  const git = new GitService(config.runtime === "host" ? null : (realpathOrNull(config.projectsDir) ?? config.projectsDir));
  const processes = new ProcessService(config, repos, logs, hub, logger.child("processes"), stopGraceMs);
  const syncBack = new SyncBackService(config, git, repos, hub, logger.child("sync-back"), options.syncBack);
  syncBack.start();
  const syncWatch = new SyncWatcher(config, syncBack, hub, logger.child("sync-watch"), options.syncWatch);
  syncWatch.start();
  const claudeAccounts = new ClaudeAccountService(config, repos);
  const projects = new ProjectService(config, git, hub, processes, syncBack, repos, logger.child("projects"), (id): string[] => [
    ...processes.running().filter((process) => process.projectId === id).map((process) => `process ${process.name}`),
    ...builds.activeBuilds().filter((build) => build.projectId === id).map((build) => `build ${build.id}`),
    ...terminals.running().filter((terminal) => terminal.projectId === id).map((terminal) => `terminal ${terminal.title}`),
    ...agentRuns.running().filter((run) => run.projectId === id).map((run) => `agent run ${run.id}`),
  ], (id) => claudeAccounts.projectAccountId(id));
  const autoProjects = new AutoProjectService(config, projects, logger.child("auto-projects"), options.autoProjects);
  autoProjects.start();
  const projectLinkWatch = new ProjectLinkWatcher(config, projects, logger.child("project-links"));
  projectLinkWatch.start();
  const claudeCommands = new ClaudeCommandService(projects, claudeAccounts, options.claudeCommands);
  const providers = new ProviderService(config, repos, hub, claudeAccounts, logger.child("providers"));
  const opencodeModels = new OpencodeModelService(() => providers.opencodeExec());
  const deploys = new DeployService(config, repos, hub, projects, logger.child("deploys"), options.deploys);
  deploys.start();
  const terminals = new TerminalService(config, repos, hub, projects, claudeAccounts, logger.child("terminals"), LIMITS.terminalScrollbackBytes, stopGraceMs);
  const inbox = new InboxService(repos, hub, logger.child("inbox"));
  inbox.follow(hub);
  const liveDeviceIds = () => claims.liveDeviceIds();
  const push = new PushService(config, repos, logger.child("push"), { liveDeviceIds, ...options.push });
  push.follow(hub);
  const artifacts = new ArtifactService(config, repos, hub, inbox, projects, logger.child("artifacts"));
  const buildOutputs = new BuildOutputService(projects);
  const receivedFiles = new ReceivedFileService(config);
  const projectFiles = new ProjectFileService(projects, git, logger.child("files"));
  const builds = new BuildService(config, repos, logs, hub, projects, artifacts, tools, logger.child("builds"), stopGraceMs);
  const hostFolders = new HostFolderService(config);
  const display = new DisplayService(config);
  const uploads = new UploadService(config, repos, logger.child("uploads"));
  uploads.prune();
  const transcriptions = new TranscriptionService(config, uploads, repos, hub, logger.child("stt"), options.transcription);
  const tts = new TtsService(config, logger.child("tts"), options.tts);
  const speechScripts = new SpeechScriptService(config, repos, providers, claudeAccounts, projects, uploads, logger.child("tts"));
  const brain = new BrainService(config, repos, hub, providers, claudeAccounts, projects, uploads, logger.child("brain"));
  brain.reconcile();
  const agentRuns = new AgentRunService(config, repos, hub, uploads, projects, claudeAccounts, providers, logger.child("agent"), stopGraceMs, git, brain);
  const issues = new IssueService(repos, hub, projects, agentRuns, logger.child("issues"));
  issues.reconcile();
  issues.follow();
  agentRuns.watchLimits();
  const verdicts = new VerdictService(repos, hub, { inbox, agentRuns, projects, builds, processes }, logger.child("verdicts"));
  verdicts.reconcile();
  verdicts.follow();
  const status = new StatusService(config, VERSION, tools, display, () => ({
    projects: projects.count(),
    runningProcesses: processes.runningCount(),
    activeBuilds: builds.activeCount(),
    terminals: terminals.runningCount(),
    agentRuns: agentRuns.runningCount(),
  }));
  const identity = new IdentityService(config, logger.child("identity"), options.identity);
  const claudeAuth = new ClaudeAuthService(config, logger.child("claude-auth"));
  const taildrop = new TaildropService(config, artifacts, logger.child("taildrop"), options.taildrop);
  const claudeHooks = new ClaudeHookService(config, inbox, agentRuns, terminals, logger.child("hooks"));
  const ports = new PortService(config, processes, identity);
  const browser = new BrowserService(config, identity);
  const android = new AndroidLinkService(config, logger.child("android"), options.androidLink);
  const ios = new IosLinkService(logger.child("ios"), { hostRuntime: config.runtime === "host", ...options.iosLink });
  const appRuns = new AppRunService(config, hub, processes, projects, display, android, ios, identity, logger.child("app-runs"), options.appRuns);
  const usage = new UsageService(config, { runs: () => [...agentRuns.list(), ...agentRuns.list({ archived: true })], terminals: () => terminals.list() });
  const liveActivity = new LiveActivityService(
    config,
    repos,
    {
      runs: () => [...agentRuns.list(), ...agentRuns.list({ archived: true })],
      reply: (runId) => agentRuns.lastReply(runId),
      progress: (runId) => agentRuns.progress(runId),
      onReply: (listener) => agentRuns.onReply(listener),
      processes: () => processes.running(),
      builds: () => builds.activeBuilds(),
      usage: (days) => usage.usage({ days }),
      projectName: async (id) => (await projects.get(id)).name,
      sandboxName: async () => (await identity.selfNode())?.hostName ?? null,
    },
    logger.child("live-activity"),
    { liveDeviceIds, ...options.liveActivity },
  );
  liveActivity.start(hub);
  const runtime = new RuntimeMirror(
    config,
    { version: VERSION, apiUrl: localApiUrl(config), repos, processes, terminals, builds, agentRuns, display },
    logger.child("runtime"),
    options.runtimeDebounceMs,
  );
  runtime.start(hub);
  const vncSessions = new VncSessionRegistry();
  const sandboxRuntime = new SandboxRuntimeService(
    config,
    { processes, appRuns, agentRuns, terminals, vncSessions },
    logger.child("sandbox-runtime"),
    { stopGraceMs, ...options.sandboxRuntime },
  );

  let closing: Promise<void> | null = null;
  const close = () => {
    closing ??= (async () => {
      syncBack.stop();
      syncWatch.stop();
      autoProjects.stop();
      projectLinkWatch.stop();
      deploys.stop();
      providers.close();
      await appRuns.shutdown();
      await Promise.allSettled([android.shutdown(), ios.shutdown(), builds.shutdown(), processes.shutdown(), terminals.shutdown(), agentRuns.shutdown()]);
      await runtime.stop();
      await liveActivity.stop();
      logs.flushAll();
      db.close();
    })();
    return closing;
  };

  return {
    config,
    logger,
    version: VERSION,
    token: resolved.token,
    tokenSource: resolved.source,
    hub,
    db,
    repos,
    logs,
    tickets: new TicketStore(options.ticketTtlMs),
    claims,
    tools,
    processes,
    projects,
    autoProjects,
    syncBack,
    deploys,
    terminals,
    artifacts,
    buildOutputs,
    receivedFiles,
    projectFiles,
    builds,
    display,
    hostFolders,
    browser,
    agentRuns,
    issues,
    verdicts,
    brain,
    status,
    identity,
    taildrop,
    claudeAuth,
    claudeAccounts,
    claudeLimits: new ClaudeLimitsService(claudeAccounts),
    claudeCommands,
    opencodeModels,
    providers,
    inbox,
    push,
    liveActivity,
    claudeHooks,
    ports,
    android,
    ios,
    appRuns,
    usage,
    sessions: new SessionService(usage, agentRuns, () => [...agentRuns.list(), ...agentRuns.list({ archived: true })]),
    uploads,
    transcriptions,
    tts,
    speechScripts,
    runtime,
    vncSessions,
    sandboxRuntime,
    context: () => readAgentContext(config.agentDir),
    close,
  };
}
