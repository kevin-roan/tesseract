import { join } from "node:path";
import type { Server, ServerWebSocket } from "bun";
import {
  AndroidScreenQuerySchema,
  BootSimulatorSchema,
  DecideIosInstallSchema,
  DESKTOP_BINARY_HEADER_BYTES,
  DESKTOP_LIMITS,
  DesktopPublishQuerySchema,
  DesktopViewQuerySchema,
  DeviceScreenClientMessageSchema,
  IosScreenQuerySchema,
  HostAppRunActionRequestSchema,
  HostAppRunLogsQuerySchema,
  LogTailQuerySchema,
  StopSignalQuerySchema,
  CreateHostTerminalSchema,
  errorBody,
  HOST_DOCKER_SPEC_HEADER,
  HOST_SHELL_SERVICE,
  HostDockerSpecSchema,
  isIdOfKind,
  LIMITS,
  LinkSandboxSchema,
  parseJson,
  parseJsonWith,
  PROTOCOL_VERSION,
  restPaths,
  routePatterns,
  StartEmulatorSchema,
  TerminalClientMessageSchema,
  TICKET_PARAM,
  UpdateAndroidStreamSchema,
  VNC_WS_SUBPROTOCOL,
  UpdateHostToolchainSchema,
  UpdateIosStreamSchema,
  validate,
  wsPaths,
  type DeviceScreenServerMessage,
  type StopSignal,
  type HostHealth,
  type HostWorkspaceAccess,
  type Schema,
  type TerminalServerMessage,
} from "@tesseract/protocol";
import { NETNS_WATCHDOG, NetnsWatchdog } from "@tesseract/protocol/netns";
import { DeviceClaims, parseClaimBody, type DeviceClaimsOptions } from "../auth/device-claims";
import { RateLimiter } from "../auth/rate-limit";
import { TicketStore } from "../auth/tickets";
import { badRequest, errorMessage, forbidden, HttpError, notFound, unavailable } from "../core/errors";
import { createLogger, type Logger } from "../core/logger";
import androidPage from "../ui/android.html";
import desktopPage from "../ui/desktop.html";
import iosPage from "../ui/ios.html";
import hostTerminalPage from "../ui/host-terminal.html";
import vncPage from "../ui/vnc.html";
import type { VncBridge } from "../services/vnc-bridge";
import { VERSION } from "../version";
import { HostAndroid, type HostAndroidOptions } from "./android";
import type { ScreenClient, ScreenRequest } from "./android/screen";
import { HostAppRuns, StartHostAppRunSchema, type HostAppRunsOptions } from "./app-runs";
import { DesktopAudit } from "./desktop/audit";
import { HostDesktop, type DesktopConnection, type DesktopViewerIdentity, type DesktopViewRequest, type HostDesktopOptions } from "./desktop/broker";
import { embeddedNodeWhois, publisherRefusal, type PeerAddress, type ProxiedPeerCheck } from "./desktop/locality";
import { HostDisplay, openDisplayBridge, type HostDisplayOptions } from "./display";
import { HostAuth } from "./auth";
import { HostDocker, type HostDockerOptions } from "./docker";
import type { HostConfig } from "./config";
import { HostIos, type HostIosOptions } from "./ios";
import type { IosScreenRequest } from "./ios/screen";
import { HostDeviceTokenStore, HostStateStore } from "./state";
import { HostTerminals } from "./terminals";
import { HostToolchainSettings, type HostToolchainOptions } from "./toolchain";
import type { LocalLinkDiscovery } from "./android/link";
import { hostWorkspaceAccess, linkedRepositories, loadHostWorkspaceConfig, localWorkspaceLink } from "./workspace";

type WsData = {
  kind: "terminal" | "screen" | "iosScreen" | "vnc" | "desktopView" | "desktopPublish";
  id: string;
  request: ScreenRequest;
  ios: IosScreenRequest;
  screen: ScreenClient | null;
  cleanup: (() => void) | null;
  bridge?: VncBridge;
  viewer?: { identity: DesktopViewerIdentity; request: DesktopViewRequest };
  desktop?: DesktopConnection;
};

export type HostShellOptions = {
  now?: () => number;
  logger?: Logger;
  stopGraceMs?: number;
  /** Program the `claude` terminals run through the login shell (tests point it elsewhere). */
  claudeBin?: string;
  android?: HostAndroidOptions;
  ios?: HostIosOptions;
  toolchain?: Omit<HostToolchainOptions, "emulatorActive">;
  docker?: HostDockerOptions;
  /** How often to look for a sandbox left in its tailscale sidecar's old network namespace; 0 turns it off. */
  netnsIntervalMs?: number;
  /** The host workspace controller a paired device may reach (tests replace it); `null` before it was set up. */
  workspace?: () => HostWorkspaceAccess | null;
  /** The direct-access controller the emulator and Simulator link to while no sandbox link is set; null turns that off. */
  localLink?: LocalLinkDiscovery | null;
  claims?: DeviceClaimsOptions;
  display?: HostDisplayOptions;
  /** `proxied` replaces the embedded tailnet node's whois lookup (tests). */
  desktop?: Omit<HostDesktopOptions, "now"> & { proxied?: ProxiedPeerCheck | null };
  appRuns?: Partial<HostAppRunsOptions>;
};

export type HostShell = {
  server: Server<WsData>;
  url: URL;
  auth: HostAuth;
  claims: DeviceClaims;
  terminals: HostTerminals;
  android: HostAndroid;
  ios: HostIos;
  toolchain: HostToolchainSettings;
  display: HostDisplay;
  desktop: HostDesktop;
  appRuns: HostAppRuns;
  /** Settles once a running emulator was adopted and the stored sandbox link dialled. */
  ready: Promise<void>;
  stop: () => Promise<void>;
};

const MAX_BODY_BYTES = 64 * 1024;
/** `POST /v1/host/docker` streams deploy bundles (up to `LIMITS.maxDeployBundleBytes`) and image build contexts as stdin. */
const MAX_REQUEST_BODY_BYTES = LIMITS.maxDeployBundleBytes + 64 * 1024 * 1024;
const MAX_CLIENT_MESSAGE_BYTES = 1024 * 1024;
const BACKPRESSURE_LIMIT_BYTES = 16 * 1024 * 1024;
/** Bun has one limit for every socket: the publisher's frames set it, the others are held to `MAX_CLIENT_MESSAGE_BYTES`. */
const MAX_WS_MESSAGE_BYTES = DESKTOP_LIMITS.maxFrameBytes + DESKTOP_BINARY_HEADER_BYTES;
const PUBLISHER_TICKETS_PER_MINUTE = 30;
const DESKTOP_AUDIT_FILE = "desktop-audit.jsonl";
const HOST_DEVICE_ID = "host";
const NORMAL_CLOSURE = 1000;
const MESSAGE_TOO_BIG = 1009;
const INTERNAL_ERROR = 1011;
const HTTP_IDLE_TIMEOUT_SEC = 60;
const ACTIVE_EMULATOR_STATES = new Set<string>(["starting", "running", "stopping"]);

const TERMINAL_PATH = new RegExp(`^${routePatterns.rest.terminal.replace(":id", "([^/]+)")}$`);
const STREAM_PATH = new RegExp(`^${routePatterns.ws.terminalStream.replace(":id", "([^/]+)")}$`);
const IOS_INSTALL_PATH = new RegExp(`^${routePatterns.rest.iosInstall.replace(":id", "([^/]+)")}$`);
const APP_RUN_PATH = new RegExp(`^${routePatterns.rest.hostAppRun.replace(":id", "([^/]+)")}$`);
const APP_RUN_LOGS_PATH = new RegExp(`^${routePatterns.rest.hostAppRunLogs.replace(":id", "([^/]+)")}$`);
const APP_RUN_ACTIONS_PATH = new RegExp(`^${routePatterns.rest.hostAppRunActions.replace(":id", "([^/]+)")}$`);
const DEVICE_PATH = new RegExp(`^${routePatterns.rest.authDevice.replace(":id", "([^/]+)")}$`);

const DESKTOP_THUMBNAIL_PATH = new RegExp(`^${routePatterns.rest.desktopSourceThumbnail.replace(":id", "([^/]+)")}$`);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
};

function respond(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: CORS_HEADERS });
}

function fail(error: HttpError): Response {
  const headers: Record<string, string> = { ...CORS_HEADERS };
  if (error.code === "unauthorized") headers["WWW-Authenticate"] = 'Bearer realm="tesseract-host"';
  return Response.json(errorBody(error.code, error.message), { status: error.status, headers });
}

function decodeId(match: RegExpExecArray | null): string | null {
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function dockerSpec(request: Request) {
  const header = request.headers.get(HOST_DOCKER_SPEC_HEADER);
  if (!header) throw badRequest(`Missing ${HOST_DOCKER_SPEC_HEADER} header`);
  const result = parseJsonWith(HostDockerSpecSchema, header);
  if (!result.ok) throw badRequest(`Invalid ${HOST_DOCKER_SPEC_HEADER} header: ${result.error.message}`);
  return result.value;
}

function stopSignal(url: URL): StopSignal | undefined {
  const query = validate(StopSignalQuerySchema, { signal: url.searchParams.get("signal") ?? undefined });
  if (!query.ok) throw badRequest("signal must be SIGTERM or SIGKILL");
  return query.value.signal;
}

async function readBody<T>(request: Request, schema: Schema<T>): Promise<T> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw badRequest("Request body too large");
  const parsed = parseJson(text);
  if (!parsed.ok) throw badRequest(`Request body must be JSON: ${parsed.error.message}`);
  const result = validate(schema, parsed.value);
  if (!result.ok) throw badRequest(`Invalid request body: ${result.error.message}`);
  return result.value;
}

export function startHostShell(config: HostConfig, options: HostShellOptions = {}): HostShell {
  const logger = options.logger ?? createLogger("info", "host-shell");
  const store = new HostStateStore(config.stateDir, config.stateFile);
  store.ensureToken();
  const claims = new DeviceClaims(config.account, "host-shell", config.hostId, new HostDeviceTokenStore(store), logger, config.tailnet, { now: options.now, ...options.claims });
  void claims.start();
  const auth = new HostAuth(store, claims);
  const tickets = new TicketStore();
  const publisherTickets = new TicketStore();
  const publisherTicketLimiter = new RateLimiter(PUBLISHER_TICKETS_PER_MINUTE, 60_000, options.now);
  const workspace = options.workspace ?? (() => hostWorkspaceAccess(process.env));
  const toolchain = new HostToolchainSettings(config.android, store, logger, {
    ...options.toolchain,
    emulatorActive: () => ACTIVE_EMULATOR_STATES.has(android.emulator.current().state),
  });
  toolchain.init();
  const docker = new HostDocker(logger, options.docker);
  const netns = new NetnsWatchdog({
    docker: (args, timeoutMs) => docker.exec(args, timeoutMs),
    project: () => process.env.TESSERACT_COMPOSE_PROJECT || null,
    log: (message, repair) => {
      if (repair.ok) logger.info("sandbox network repaired", { detail: message, project: repair.project });
      else logger.warn("sandbox network repair failed", { detail: message, project: repair.project });
    },
  });
  const netnsInterval = options.netnsIntervalMs ?? NETNS_WATCHDOG.intervalMs;
  const netnsTimer = netnsInterval > 0 ? setInterval(() => void netns.check().catch(() => undefined), netnsInterval) : null;
  netnsTimer?.unref();
  const terminals = new HostTerminals(config.shell, config.home, logger, undefined, options.stopGraceMs, options.claudeBin, () => toolchain.terminalEnv());
  const localLink = options.localLink === undefined ? () => localWorkspaceLink(process.env) : options.localLink;
  const android = new HostAndroid(config.android, store, { hostId: config.hostId, version: VERSION }, logger, { localLink, ...options.android });
  const ios = new HostIos(config.ios, store, { hostId: config.hostId, version: VERSION }, logger, { localLink, ...options.ios });
  const display = new HostDisplay(logger, options.display);
  const { proxied, ...desktopOptions } = options.desktop ?? {};
  const proxiedPeer = proxied !== undefined ? proxied : config.embeddedWhoisSocket ? embeddedNodeWhois(config.embeddedWhoisSocket) : null;
  const desktop = new HostDesktop(new DesktopAudit(join(config.stateDir, DESKTOP_AUDIT_FILE), logger, { now: options.now }), logger, { ...desktopOptions, now: options.now });
  const appRuns = new HostAppRuns(display, logger, {
    projects: () => {
      try {
        return linkedRepositories(loadHostWorkspaceConfig(process.env, {}, false));
      } catch {
        return [];
      }
    },
    ...options.appRuns,
  });
  const ready = Promise.all([
    android.init().catch((error: unknown) => logger.error("android init failed", { error: errorMessage(error) })),
    ios.init().catch((error: unknown) => logger.error("ios init failed", { error: errorMessage(error) })),
  ]).then(() => undefined);
  const health: HostHealth = { ok: true, service: HOST_SHELL_SERVICE, version: VERSION, protocolVersion: PROTOCOL_VERSION, hostId: config.hostId, name: config.hostId };

  async function requireLocalPublisher(request: Request, peer: PeerAddress | null): Promise<void> {
    const refusal = await publisherRefusal(request.headers, peer, config.bind, proxiedPeer);
    if (refusal === null) return;
    logger.warn("refused a desktop publisher", { address: peer?.address ?? null, reason: refusal });
    throw forbidden(refusal);
  }

  function viewerIdentity(subject: string | null, address: string | null): DesktopViewerIdentity {
    const deviceId = subject ?? HOST_DEVICE_ID;
    const name = claims.list().devices.find((device) => device.id === deviceId)?.name ?? deviceId;
    return { deviceId, deviceName: name.slice(0, DESKTOP_LIMITS.maxSourceNameLength), address };
  }

  async function route(request: Request, server: Server<WsData>): Promise<Response | undefined> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const authorization = request.headers.get("authorization");

    if (method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
    if (path === restPaths.health() && method === "GET") return respond(health);

    const streamId = decodeId(STREAM_PATH.exec(path));
    if (streamId !== null) {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") throw badRequest("WebSocket upgrade required");
      if (!tickets.consume(url.searchParams.get(TICKET_PARAM))) throw new HttpError("unauthorized", "Missing, expired or already used ticket");
      if (!isIdOfKind("terminal", streamId) || !terminals.has(streamId)) throw notFound(`Terminal ${streamId.slice(0, 80)} not found`);
      if (server.upgrade(request, { data: { kind: "terminal", id: streamId, request: {}, ios: {}, screen: null, cleanup: null } })) return undefined;
      throw badRequest("WebSocket upgrade failed");
    }

    if (path === wsPaths.hostDisplayVnc() || path === wsPaths.vnc()) {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") throw badRequest("WebSocket upgrade required");
      if (!tickets.consume(url.searchParams.get(TICKET_PARAM))) throw new HttpError("unauthorized", "Missing, expired or already used ticket");
      const bridge = await openDisplayBridge(display);
      const offered = (request.headers.get("sec-websocket-protocol") ?? "").split(",").map((entry) => entry.trim());
      const headers = offered.includes(VNC_WS_SUBPROTOCOL) ? { "Sec-WebSocket-Protocol": VNC_WS_SUBPROTOCOL } : undefined;
      if (server.upgrade(request, { headers, data: { kind: "vnc", id: "vnc", request: {}, ios: {}, screen: null, cleanup: null, bridge } })) return undefined;
      bridge.clientClosed();
      throw badRequest("WebSocket upgrade failed");
    }

    if (path === wsPaths.androidScreen()) {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") throw badRequest("WebSocket upgrade required");
      const query = validate(AndroidScreenQuerySchema, {
        ticket: url.searchParams.get(TICKET_PARAM),
        maxSize: url.searchParams.get("maxSize") ?? undefined,
        serial: url.searchParams.get("serial") ?? undefined,
        codec: url.searchParams.get("codec") ?? undefined,
      });
      if (!query.ok) throw badRequest(`Invalid query: ${query.error.message}`);
      if (!tickets.consume(query.value.ticket)) throw new HttpError("unauthorized", "Missing, expired or already used ticket");
      const { ticket: _ticket, ...screen } = query.value;
      if (server.upgrade(request, { data: { kind: "screen", id: "screen", request: screen, ios: {}, screen: null, cleanup: null } })) return undefined;
      throw badRequest("WebSocket upgrade failed");
    }

    if (path === wsPaths.iosScreen()) {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") throw badRequest("WebSocket upgrade required");
      const query = validate(IosScreenQuerySchema, {
        ticket: url.searchParams.get(TICKET_PARAM),
        maxSize: url.searchParams.get("maxSize") ?? undefined,
        udid: url.searchParams.get("udid") ?? undefined,
        codec: url.searchParams.get("codec") ?? undefined,
      });
      if (!query.ok) throw badRequest(`Invalid query: ${query.error.message}`);
      if (!tickets.consume(query.value.ticket)) throw new HttpError("unauthorized", "Missing, expired or already used ticket");
      const { ticket: _ticket, ...screen } = query.value;
      if (server.upgrade(request, { data: { kind: "iosScreen", id: "ios-screen", request: {}, ios: screen, screen: null, cleanup: null } })) return undefined;
      throw badRequest("WebSocket upgrade failed");
    }

    if (path === wsPaths.desktopView()) {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") throw badRequest("WebSocket upgrade required");
      const param = (name: string) => url.searchParams.get(name) ?? undefined;
      const query = validate(DesktopViewQuerySchema, {
        ticket: url.searchParams.get(TICKET_PARAM),
        source: param("source"),
        codec: param("codec"),
        maxSize: param("maxSize"),
        maxFps: param("maxFps"),
        control: param("control"),
      });
      if (!query.ok) throw badRequest(`Invalid query: ${query.error.message}`);
      const { ticket, source, control, ...view } = query.value;
      const redeemed = tickets.redeem(ticket);
      if (!redeemed) throw new HttpError("unauthorized", "Missing, expired or already used ticket");
      const viewer = {
        identity: viewerIdentity(redeemed.subject, server.requestIP(request)?.address ?? null),
        request: { ...view, sourceId: source, control: control === "1" },
      };
      if (server.upgrade(request, { data: { kind: "desktopView", id: "desktop-view", request: {}, ios: {}, screen: null, cleanup: null, viewer } })) return undefined;
      throw badRequest("WebSocket upgrade failed");
    }

    if (path === wsPaths.desktopPublish()) {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") throw badRequest("WebSocket upgrade required");
      const query = validate(DesktopPublishQuerySchema, { ticket: url.searchParams.get(TICKET_PARAM) });
      if (!query.ok) throw badRequest(`Invalid query: ${query.error.message}`);
      await requireLocalPublisher(request, server.requestIP(request));
      if (!publisherTickets.consume(query.value.ticket)) throw new HttpError("unauthorized", "Missing, expired or already used ticket");
      if (server.upgrade(request, { data: { kind: "desktopPublish", id: "desktop-publish", request: {}, ios: {}, screen: null, cleanup: null } })) return undefined;
      throw badRequest("WebSocket upgrade failed");
    }

    if (path === restPaths.desktopPublisherTicket() && method === "POST") {
      auth.requireHostToken(authorization, "publish this computer's screens");
      await requireLocalPublisher(request, server.requestIP(request));
      if (!publisherTicketLimiter.allow(HOST_DEVICE_ID)) throw new HttpError("rate_limited", "Too many publisher tickets; try again in a minute");
      return respond(publisherTickets.issue());
    }
    if (path === restPaths.desktopAudit() && method === "GET") {
      auth.requireHostToken(authorization, "read the desktop audit log");
      return respond(desktop.auditLog());
    }

    if (path === restPaths.authClaim() && method === "POST") {
      const peer = server.requestIP(request);
      claims.admit(peer?.address ?? null);
      return respond(await claims.claim(parseClaimBody(await request.text()), peer ? { address: peer.address, port: peer.port } : null));
    }
    if (path === restPaths.authDevices() && method === "GET") {
      auth.requireHostToken(authorization);
      return respond(claims.list());
    }
    const deviceId = decodeId(DEVICE_PATH.exec(path));
    if (deviceId !== null && method === "DELETE") {
      auth.requireHostToken(authorization);
      claims.revoke(deviceId);
      desktop.endDevice(deviceId);
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const terminalId = decodeId(TERMINAL_PATH.exec(path));
    if (terminalId !== null && method === "GET" && url.searchParams.has(TICKET_PARAM)) {
      if (!tickets.peek(url.searchParams.get(TICKET_PARAM))) throw new HttpError("unauthorized", "Missing, expired or already used ticket");
      return respond(terminals.get(terminalId));
    }
    const androidPaths: string[] = [restPaths.android(), restPaths.androidEmulator(), restPaths.androidLink(), restPaths.androidDevices(), restPaths.androidStream(), restPaths.androidToolchain()];
    const androidPath = androidPaths.includes(path);
    const installId = decodeId(IOS_INSTALL_PATH.exec(path));
    const iosPaths: string[] = [restPaths.ios(), restPaths.iosSimulator(), restPaths.iosLink(), restPaths.iosInstalls(), restPaths.iosStream()];
    const iosPath = iosPaths.includes(path) || installId !== null;
    const appRunId = decodeId(APP_RUN_PATH.exec(path));
    const appRunLogsId = decodeId(APP_RUN_LOGS_PATH.exec(path));
    const appRunActionsId = decodeId(APP_RUN_ACTIONS_PATH.exec(path));
    const thumbnailId = decodeId(DESKTOP_THUMBNAIL_PATH.exec(path));
    const known = path === restPaths.desktop() || thumbnailId !== null || path === restPaths.hostAppRuns() || appRunLogsId !== null || appRunActionsId !== null || path === restPaths.hostDisplay() || appRunId !== null || path === restPaths.authTicket() || path === restPaths.hostWorkspace() || path === restPaths.hostDocker() || path === restPaths.terminals() || terminalId !== null || androidPath || iosPath;
    if (!known) throw notFound(`No route for ${method} ${path}`);
    const credential = auth.requireToken(authorization);

    if (path === restPaths.authTicket() && method === "POST") return respond(tickets.issue(credential.kind === "device" ? credential.id : HOST_DEVICE_ID));
    if (path === restPaths.desktop() && method === "GET") return respond(await desktop.status());
    if (thumbnailId !== null && method === "GET") {
      const jpeg = desktop.thumbnail(thumbnailId);
      if (!jpeg) throw notFound("No thumbnail for this source");
      return new Response(new Uint8Array(jpeg), { headers: { ...CORS_HEADERS, "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
    }
    if (path === restPaths.hostWorkspace() && method === "GET") {
      let access: HostWorkspaceAccess | null;
      try {
        access = workspace();
      } catch (error) {
        throw unavailable(`Could not read the host workspace: ${errorMessage(error)}`);
      }
      if (!access) throw notFound("The host workspace is not set up on this computer yet");
      return respond(access);
    }
    if (path === restPaths.hostDocker() && method === "POST") {
      const spec = dockerSpec(request);
      server.timeout(request, 0);
      const body = docker.run(spec, request.body, request.signal);
      return new Response(body, { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
    }
    if (path === restPaths.hostDisplay() && method === "GET") return respond(await display.status());
    if (path === restPaths.hostAppRuns() && method === "GET") return respond(appRuns.list());
    if (path === restPaths.hostAppRuns() && method === "POST") return respond(await appRuns.start(await readBody(request, StartHostAppRunSchema)), 201);
    if (appRunLogsId !== null && method === "GET") {
      const query = validate(HostAppRunLogsQuerySchema, { after: url.searchParams.get("after") ?? undefined });
      if (!query.ok) throw badRequest("after must be a whole number");
      return respond(appRuns.logs(appRunLogsId, query.value.after));
    }
    if (appRunActionsId !== null && method === "POST") return respond(await appRuns.action(appRunActionsId, (await readBody(request, HostAppRunActionRequestSchema)).action));
    if (appRunId !== null && method === "GET") return respond(appRuns.get(appRunId));
    if (appRunId !== null && method === "DELETE") return respond(await appRuns.stop(appRunId, stopSignal(url)));
    if (path === restPaths.terminals() && method === "GET") return respond(terminals.list());
    if (path === restPaths.terminals() && method === "POST") return respond(terminals.create(await readBody(request, CreateHostTerminalSchema)), 201);
    if (terminalId !== null && method === "GET") return respond(terminals.get(terminalId));
    if (terminalId !== null && method === "DELETE") {
      if (!isIdOfKind("terminal", terminalId)) throw notFound(`Terminal ${terminalId.slice(0, 80)} not found`);
      return respond(await terminals.close(terminalId));
    }
    if (path === restPaths.android() && method === "GET") return respond(await android.status());
    if (path === restPaths.androidEmulator() && method === "POST") return respond(await android.start(await readBody(request, StartEmulatorSchema)), 202);
    if (path === restPaths.androidEmulator() && method === "DELETE") return respond(android.stop(stopSignal(url)));
    if (path === restPaths.androidLink() && method === "POST") return respond(android.linkSandbox(await readBody(request, LinkSandboxSchema)));
    if (path === restPaths.androidLink() && method === "DELETE") return respond(android.unlinkSandbox());
    if (path === restPaths.androidDevices() && method === "GET") return respond(await android.devices());
    if (path === restPaths.androidStream() && method === "GET") return respond(android.streamSettings());
    if (path === restPaths.androidStream() && method === "PUT") return respond(android.updateStream(await readBody(request, UpdateAndroidStreamSchema)));
    if (path === restPaths.androidToolchain() && method === "GET") return respond(toolchain.status());
    if (path === restPaths.androidToolchain() && method === "PUT") return respond(toolchain.update(await readBody(request, UpdateHostToolchainSchema)));
    if (path === restPaths.ios() && method === "GET") return respond(await ios.status());
    if (path === restPaths.iosSimulator() && method === "POST") return respond(await ios.boot(await readBody(request, BootSimulatorSchema)), 202);
    if (path === restPaths.iosSimulator() && method === "DELETE") return respond(await ios.shutdownSimulator(stopSignal(url)));
    if (path === restPaths.iosLink() && method === "POST") return respond(await ios.linkSandbox(await readBody(request, LinkSandboxSchema)));
    if (path === restPaths.iosLink() && method === "DELETE") return respond(ios.unlinkSandbox());
    if (path === restPaths.iosInstalls() && method === "GET") return respond(ios.listInstalls());
    if (path === restPaths.iosStream() && method === "GET") return respond(ios.streamSettings());
    if (path === restPaths.iosStream() && method === "PUT") return respond(ios.updateStream(await readBody(request, UpdateIosStreamSchema)));
    if (installId !== null && method === "POST") {
      if (!isIdOfKind("iosInstall", installId)) throw notFound(`Install ${installId.slice(0, 80)} not found`);
      return respond(ios.decideInstall(installId, (await readBody(request, DecideIosInstallSchema)).approve));
    }
    throw new HttpError("bad_request", `${method} is not supported on ${path}`, 405);
  }

  const send = (ws: ServerWebSocket<WsData>, message: TerminalServerMessage | DeviceScreenServerMessage) => ws.send(JSON.stringify(message));

  function openScreen(ws: ServerWebSocket<WsData>): void {
    const client: ScreenClient = {
      send: (message) => send(ws, message),
      sendFrame: (frame) => ws.send(frame),
      bufferedAmount: () => ws.getBufferedAmount(),
      close: (code, reason) => ws.close(code, reason),
    };
    ws.data.screen = client;
    ws.data.cleanup = ws.data.kind === "iosScreen" ? ios.screens.attach(client, ws.data.ios) : android.screens.attach(client, ws.data.request);
  }

  function openDesktop(ws: ServerWebSocket<WsData>): void {
    const close = (code: number, reason: string) => ws.close(code, reason);
    if (ws.data.viewer) {
      const { identity, request } = ws.data.viewer;
      ws.data.desktop = desktop.attachViewer({ send: (message) => ws.send(JSON.stringify(message)), sendFrame: (frame) => ws.send(frame), bufferedAmount: () => ws.getBufferedAmount(), close }, identity, request);
    } else ws.data.desktop = desktop.attachPublisher({ send: (message) => ws.send(JSON.stringify(message)), close });
    ws.data.cleanup = ws.data.desktop.close;
  }

  const server: Server<WsData> = Bun.serve<WsData>({
    hostname: config.bind,
    port: config.port,
    development: false,
    idleTimeout: HTTP_IDLE_TIMEOUT_SEC,
    maxRequestBodySize: MAX_REQUEST_BODY_BYTES,
    routes: { [routePatterns.ui.vnc]: vncPage, [routePatterns.ui.terminal]: hostTerminalPage, [routePatterns.ui.android]: androidPage, [routePatterns.ui.ios]: iosPage, [routePatterns.ui.desktop]: desktopPage },
    async fetch(request, bunServer) {
      try {
        return await route(request, bunServer);
      } catch (error) {
        if (error instanceof HttpError) return fail(error);
        logger.error("request failed", { error: errorMessage(error) });
        return fail(new HttpError("internal", "Internal error"));
      }
    },
    websocket: {
      maxPayloadLength: MAX_WS_MESSAGE_BYTES,
      backpressureLimit: BACKPRESSURE_LIMIT_BYTES,
      closeOnBackpressureLimit: true,
      perMessageDeflate: false,
      sendPings: true,
      open(ws) {
        if (ws.data.kind === "desktopView" || ws.data.kind === "desktopPublish") {
          openDesktop(ws);
          return;
        }
        if (ws.data.kind === "vnc") {
          ws.data.bridge?.attach({ send: (chunk) => ws.send(chunk), close: (code, reason) => ws.close(code, reason), terminate: () => ws.terminate() });
          return;
        }
        if (ws.data.kind === "screen" || ws.data.kind === "iosScreen") {
          openScreen(ws);
          return;
        }
        try {
          ws.data.cleanup = terminals.attach(ws.data.id, {
            send: (message) => send(ws, message),
            close: () => ws.close(NORMAL_CLOSURE, "terminal exited"),
          });
        } catch {
          ws.close(INTERNAL_ERROR, "stream unavailable");
        }
      },
      message(ws, message) {
        if (ws.data.kind !== "desktopPublish" && message.length > MAX_CLIENT_MESSAGE_BYTES) {
          ws.close(MESSAGE_TOO_BIG, "message too big");
          return;
        }
        if (ws.data.desktop) {
          ws.data.desktop.message(message);
          return;
        }
        if (ws.data.kind === "vnc") {
          ws.data.bridge?.fromClient(message);
          return;
        }
        if (typeof message !== "string") return;
        if (ws.data.kind === "screen" || ws.data.kind === "iosScreen") {
          const parsed = parseJsonWith(DeviceScreenClientMessageSchema, message);
          if (!parsed.ok || !ws.data.screen) return;
          if (ws.data.kind === "iosScreen") ios.screens.handle(ws.data.screen, parsed.value);
          else android.screens.handle(ws.data.screen, parsed.value);
          return;
        }
        const parsed = parseJsonWith(TerminalClientMessageSchema, message);
        if (!parsed.ok) return;
        if (parsed.value.type === "input") terminals.write(ws.data.id, parsed.value.data);
        else terminals.resize(ws.data.id, parsed.value.cols, parsed.value.rows);
      },
      drain(ws) {
        if (ws.data.kind === "vnc") ws.data.bridge?.clientDrained();
        ws.data.desktop?.drained();
      },
      close(ws) {
        if (ws.data.kind === "vnc") ws.data.bridge?.clientClosed();
        ws.data.cleanup?.();
        ws.data.cleanup = null;
      },
    },
  });

  let stopping: Promise<void> | null = null;
  const stop = () => {
    stopping ??= (async () => {
      if (netnsTimer) clearInterval(netnsTimer);
      void server.stop(false);
      desktop.shutdown();
      await appRuns.shutdown();
      await Promise.all([terminals.shutdown(), android.shutdown(), ios.shutdown(), display.shutdown()]);
      await server.stop(true);
    })();
    return stopping;
  };

  const url = new URL(server.url.href);
  logger.info("host shell listening", { url: url.href, host: config.hostId, state: config.stateFile });
  return { server, url, auth, claims, terminals, android, ios, toolchain, display, desktop, appRuns, ready, stop };
}
