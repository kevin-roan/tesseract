import { hostname, networkInterfaces } from "node:os";
import { app, desktopCapturer, screen, shell, systemPreferences, type WebContents } from "electron";
import { DESKTOP_LIMITS, HOST_SHELL_PORT, type DesktopCapabilities, type DesktopCodec, type DesktopPublisherInfo } from "@tesseract/protocol";
import { isHyprland } from "../../core/hyprland";
import { createLogger } from "../../core/log";
import {
  DEFAULT_PUBLISHER_CODECS,
  DesktopPublisher,
  DesktopSession,
  FramePoller,
  HyprlandCapture,
  displayServer,
  grimTarget,
  mapSources,
  PORTAL_SOURCE_ID,
  portalSource,
  portalTarget,
  publisherUrls,
  REMOTE_DESKTOP_LABELS,
  StreamFramer,
  type CapturedDisplay,
  type CaptureRequest,
  type SourceEntry,
} from "../../core/remote-desktop";
import { createInputBackend, displayRect, RemoteInputInjector, type InputAvailability } from "../../core/remote-input";
import type { CaptureSize, RemoteDesktopAnswer, RemoteDesktopConnection, RemoteDesktopPermission, RemoteDesktopState } from "../../shared/contracts/remoteDesktop";
import { mainContext, platform } from "../context";
import { serviceEmitter } from "../ipc/_framework/events";
import { REMOTE_DESKTOP_MAIN_LABELS as LABELS } from "../labels";
import { getWindow } from "../windows/manager";
import { closeApprovalWindow, isPrivateWindow, openApprovalWindow, privateSourceIds } from "../windows/remote-desktop-windows";
import { DesktopCapture } from "./desktop-capture";
import { localHostAccess, onLocalHostAccessChanged } from "./local-host";
import { showNotification } from "./notifications";
import { currentSettings, onSettingsChanged } from "./settings";
import { setTraySharing } from "./tray";

const INFO_REFRESH_MS = 15_000;
const THUMBNAIL_QUALITY = 70;
const NOTIFICATION_ID = "remote-desktop";
const MAC_PANES: Record<RemoteDesktopPermission, string> = {
  screen: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
  accessibility: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
};

const log = createLogger("remote-desktop");
const events = serviceEmitter("remoteDesktop");

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The Electron side of remote desktop: capture, prompts, tray and settings around the core session. */
class RemoteDesktop {
  private readonly server = displayServer(process.platform, process.env);
  private readonly backend = createInputBackend({
    platform: platform(),
    displayServer: this.server,
    env: process.env,
    uid: process.getuid?.() ?? 0,
    trusted: () => process.platform !== "darwin" || systemPreferences.isTrustedAccessibilityClient(false),
  });
  private readonly hyprland = isHyprland(process.platform, process.env) ? new HyprlandCapture(process.env) : null;
  private readonly pollers = new Map<number, FramePoller>();
  private readonly framer = new StreamFramer();
  private readonly codecs = new Map<number, DesktopCodec>();
  private sources = new Map<string, SourceEntry>();
  private listing: Promise<void> | null = null;
  private listingThumbnails = false;
  private encoders: DesktopCodec[] = [...DEFAULT_PUBLISHER_CODECS];
  private input: InputAvailability = { available: false, reason: null };
  private connection: RemoteDesktopConnection = "idle";
  private sentInfo = "";
  private announced = "";
  private timer: ReturnType<typeof setInterval> | null = null;

  private readonly capture = new DesktopCapture({
    onCodecs: (codecs) => {
      // Only ever shrinks: an encoder that failed once is not offered again until the app restarts.
      const usable = this.encoders.filter((codec) => codecs.includes(codec));
      if (usable.length > 0) this.encoders = usable;
      void this.sendInfo();
    },
    onCrash: (streamIds) => {
      streamIds.forEach((streamId) => this.stopPoller(streamId));
      for (const streamId of streamIds) this.streamEnded(streamId, "error", REMOTE_DESKTOP_LABELS.captureCrashed);
    },
  });

  private readonly session: DesktopSession = new DesktopSession({
    send: (value) => this.publisher.send(value),
    policy: () => currentSettings().remoteDesktopPolicy,
    inputProblem: () => (this.input.available ? null : (this.input.reason ?? REMOTE_DESKTOP_LABELS.controlDenied)),
    source: async (sourceId) => {
      if (!this.sources.has(sourceId)) await this.refreshSources(false);
      return this.sources.get(sourceId)?.source ?? null;
    },
    prepare: () => {
      this.endWithMainWindow();
      return this.capture.prepare();
    },
    capture: {
      start: (request) => void this.startCapture(request),
      stop: (streamId) => {
        this.codecs.delete(streamId);
        this.framer.reset(streamId);
        this.stopPoller(streamId);
        this.capture.stop(streamId);
      },
      keyFrame: (streamId) => this.capture.send({ type: "key-frame", streamId }),
      tune: (streamId, bitRate, maxFps) => {
        this.pollers.get(streamId)?.tune(maxFps);
        this.capture.send({ type: "tune", streamId, bitRate, maxFps });
      },
    },
    input: {
      inject: (viewerId, sourceId, event) => {
        const target = this.sources.get(sourceId)?.target;
        if (target) this.injector.inject(viewerId, target, event);
      },
      release: (viewerId) => void this.injector.release(viewerId).then(() => this.restBackend()),
    },
    audit: (line) => log.info(line),
    onChange: () => this.changed(),
  });

  private readonly injector: RemoteInputInjector = new RemoteInputInjector({
    backend: this.backend,
    allowed: (viewerId) => this.session.mayControl(viewerId),
    onError: (error) => log.warn(`input failed: ${message(error)}`),
  });

  private readonly publisher: DesktopPublisher = new DesktopPublisher({
    info: async () => {
      const info = await this.info(true);
      this.sentInfo = JSON.stringify(info);
      return info;
    },
    urls: (url) =>
      publisherUrls(
        url,
        Number(process.env.TESSERACT_HOST_SHELL_PORT) || HOST_SHELL_PORT,
        Object.values(networkInterfaces()).flatMap((entries) => (entries ?? []).map((entry) => entry.address)),
      ),
    onMessage: (value) => {
      if (value.type === "list-sources") void this.publishSources(value.thumbnails);
      else this.session.handle(value);
    },
    onState: (state) => {
      if (this.connection === state) return;
      this.connection = state;
      log.info(`host shell connection: ${state}`);
      this.changed();
    },
    onDisconnect: () => this.session.reset(),
    onError: (text) => log.debug(`connecting to the host shell failed: ${text}`),
  });

  start(): () => void {
    this.publisher.setEndpoint(localHostAccess());
    const stopAccess = onLocalHostAccessChanged((access) => this.publisher.setEndpoint(access));
    const stopSettings = onSettingsChanged((next, previous) => {
      if (next.remoteDesktopPolicy === previous.remoteDesktopPolicy) return;
      log.info(`policy changed: ${previous.remoteDesktopPolicy} -> ${next.remoteDesktopPolicy}`);
      this.session.policyChanged();
      if (next.remoteDesktopPolicy === "off") this.session.stopAll("turned off in Settings");
      void this.sendInfo();
      this.changed();
    });
    const displaysChanged = () => void this.publishSources(false);
    screen.on("display-added", displaysChanged);
    screen.on("display-removed", displaysChanged);
    screen.on("display-metrics-changed", displaysChanged);
    this.timer = setInterval(() => void this.sendInfo(true), INFO_REFRESH_MS);
    this.timer.unref();
    return () => {
      if (this.timer) clearInterval(this.timer);
      screen.off("display-added", displaysChanged);
      screen.off("display-removed", displaysChanged);
      screen.off("display-metrics-changed", displaysChanged);
      stopSettings();
      stopAccess();
      this.publisher.setEndpoint(null);
      this.session.reset();
      closeApprovalWindow();
      this.capture.close();
      this.backend.dispose();
    };
  }

  async state(): Promise<RemoteDesktopState> {
    await Promise.all([this.probeInput(), this.hyprland?.probe()]);
    return this.snapshot();
  }

  answer(approvalId: string, answer: RemoteDesktopAnswer): void {
    this.session.answer(approvalId, answer);
  }

  revokeControl(viewerId: string): void {
    this.session.revokeControl(viewerId);
  }

  stopSharing(reason = "by the desktop user"): void {
    this.session.stopAll(reason);
  }

  async openPermission(permission: RemoteDesktopPermission): Promise<void> {
    if (process.platform !== "darwin") return;
    // Asking once is what lists the app in the pane the user is about to see.
    if (permission === "accessibility") systemPreferences.isTrustedAccessibilityClient(true);
    else await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1, height: 1 } }).catch(() => []);
    await shell.openExternal(MAC_PANES[permission]);
  }

  ownsCapture(sender: WebContents): boolean {
    return this.capture.owns(sender);
  }

  captureReady(codecs: DesktopCodec[]): void {
    this.capture.markReady(codecs);
  }

  captureStarted(streamId: number, size: CaptureSize): void {
    const codec = this.codecs.get(streamId);
    if (!codec || !this.session.hasStream(streamId)) return;
    this.framer.reset(streamId);
    const portal = this.sources.get(PORTAL_SOURCE_ID);
    if (portal) portal.target = portalTarget(this.displays(), { width: size.sourceWidth, height: size.sourceHeight }) ?? portal.target;
    this.publisher.send({ type: "stream", streamId, codec, width: size.width, height: size.height });
  }

  captureEnded(streamId: number, reason: "source-gone" | "error", text: string | null): void {
    this.stopPoller(streamId);
    this.capture.ended(streamId);
    this.streamEnded(streamId, reason, text);
  }

  captureFrame(streamId: number, keyFrame: boolean, data: Uint8Array): boolean {
    const codec = this.codecs.get(streamId);
    if (codec && this.session.hasStream(streamId) && data.length <= DESKTOP_LIMITS.maxFrameBytes) {
      const messages = codec === "h264" ? this.framer.h264(streamId, keyFrame, data) : this.framer.jpeg(streamId, data);
      for (const entry of messages) this.publisher.sendBinary(entry);
    }
    return this.publisher.bufferedAmount() > DESKTOP_LIMITS.backpressureBytes;
  }

  private streamEnded(streamId: number, reason: "source-gone" | "stopped" | "error", text: string | null): void {
    if (text) log.warn(`stream ${streamId} ended: ${text}`);
    this.codecs.delete(streamId);
    this.framer.reset(streamId);
    this.session.streamEnded(streamId, reason, text);
  }

  private async startCapture(request: CaptureRequest): Promise<void> {
    const { sourceId, ...rest } = request;
    this.codecs.set(request.streamId, request.codec);
    let captureId: string | null = sourceId;
    if (sourceId === PORTAL_SOURCE_ID) {
      captureId = await this.pickFromPortal();
      if (this.codecs.get(request.streamId) !== request.codec || !this.session.hasStream(request.streamId)) return;
    }
    if (grimTarget(sourceId)) this.startPoller(rest, sourceId);
    else if (captureId === null) this.streamEnded(request.streamId, "stopped", REMOTE_DESKTOP_LABELS.portalCancelled);
    else this.capture.start({ ...rest, captureId });
  }

  /** Hyprland: this process grabs the pictures, the capture window only encodes them. */
  private startPoller(request: Omit<CaptureRequest, "sourceId">, sourceId: string): void {
    const { hyprland } = this;
    const { streamId } = request;
    if (!hyprland) return;
    this.stopPoller(streamId);
    this.capture.start({ ...request, captureId: sourceId, pushed: true });
    const poller = new FramePoller(
      {
        grab: () => hyprland.grab(sourceId),
        onFrame: (data) => this.capture.send({ type: "image", streamId, data }),
        onGone: () => {
          this.capture.stop(streamId);
          this.captureEnded(streamId, "source-gone", null);
        },
      },
      request.maxFps,
    );
    this.pollers.set(streamId, poller);
    poller.start();
  }

  private stopPoller(streamId: number): void {
    this.pollers.get(streamId)?.stop();
    this.pollers.delete(streamId);
  }

  /** Opens the Wayland portal's picker on this computer. */
  private async pickFromPortal(): Promise<string | null> {
    try {
      const [picked] = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } });
      return picked?.id ?? null;
    } catch (error) {
      log.warn(`the screen picker failed: ${message(error)}`);
      return null;
    }
  }

  private displays(): CapturedDisplay[] {
    const primary = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((display) => ({
      id: String(display.id),
      label: display.label,
      primary: display.id === primary,
      rect:
        process.platform === "win32"
          ? screen.dipToScreenRect(null, display.bounds)
          : displayRect(platform(), this.server === "wayland", display.bounds, display.scaleFactor),
      width: display.bounds.width * display.scaleFactor,
      height: display.bounds.height * display.scaleFactor,
    }));
  }

  private refreshSources(thumbnails: boolean): Promise<void> {
    if (this.listing && (this.listingThumbnails || !thumbnails)) return this.listing;
    this.listingThumbnails = thumbnails;
    const listing = this.listSources(thumbnails).finally(() => {
      if (this.listing === listing) this.listing = null;
    });
    this.listing = listing;
    return listing;
  }

  private async listSources(thumbnails: boolean): Promise<void> {
    let entries: SourceEntry[] = [];
    if (this.hyprland && (await this.hyprland.probe())) entries = await this.hyprland.list(thumbnails, isPrivateWindow);
    else if (this.server === "wayland") entries = portalSource(this.displays());
    else if (this.captureProblem() === null) {
      const size = thumbnails ? DESKTOP_LIMITS.thumbnailMaxWidth : 0;
      const captured = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: size, height: size }, fetchWindowIcons: false });
      entries = mapSources(
        captured.map((source) => ({
          id: source.id,
          name: source.name,
          displayId: source.display_id,
          thumbnail: thumbnails && !source.thumbnail.isEmpty() ? source.thumbnail.toJPEG(THUMBNAIL_QUALITY) : null,
        })),
        this.displays(),
        privateSourceIds(),
      );
    }
    this.sources = new Map(entries.map((entry) => [entry.source.id, entry]));
  }

  private async publishSources(thumbnails: boolean): Promise<void> {
    if (!this.publisher.connected()) return;
    try {
      await this.refreshSources(thumbnails);
    } catch (error) {
      log.warn(`listing screens and windows failed: ${message(error)}`);
      this.sources = new Map();
    }
    const entries = [...this.sources.values()];
    this.publisher.send({ type: "sources", sources: entries.map((entry) => entry.source) });
    for (const entry of entries) {
      if (!entry.thumbnail) continue;
      this.publisher.send({ type: "thumbnail", sourceId: entry.source.id });
      this.publisher.sendBinary(entry.thumbnail);
    }
  }

  private captureProblem(): string | null {
    if (process.platform !== "darwin") return null;
    return systemPreferences.getMediaAccessStatus("screen") === "granted" ? null : REMOTE_DESKTOP_LABELS.noScreenPermission;
  }

  private async probeInput(): Promise<void> {
    this.input = await this.backend.probe().catch((error: unknown) => ({ available: false, reason: message(error) }));
  }

  private capabilities(): DesktopCapabilities {
    const problem = this.captureProblem();
    return {
      windows: this.server !== "wayland" || (this.hyprland?.ready() ?? false),
      input: this.input.available,
      inputReason: this.input.reason,
      capture: problem === null,
      captureReason: problem,
      codecs: this.encoders,
    };
  }

  private async info(probe: boolean): Promise<DesktopPublisherInfo> {
    if (probe) await Promise.all([this.probeInput(), this.hyprland?.probe()]);
    return {
      deviceName: hostname().slice(0, DESKTOP_LIMITS.maxSourceNameLength),
      platform: platform(),
      displayServer: this.server,
      appVersion: app.getVersion(),
      capabilities: this.capabilities(),
      policy: currentSettings().remoteDesktopPolicy,
    };
  }

  private async sendInfo(probe = false): Promise<void> {
    if (!this.publisher.connected()) return;
    const info = await this.info(probe);
    const text = JSON.stringify(info);
    if (text === this.sentInfo || !this.publisher.connected()) return;
    this.sentInfo = text;
    this.publisher.send({ type: "info", info });
    events.emit("state", this.snapshot());
  }

  private snapshot(): RemoteDesktopState {
    return {
      policy: currentSettings().remoteDesktopPolicy,
      connection: this.connection,
      platform: platform(),
      displayServer: this.server,
      capabilities: this.capabilities(),
      viewers: this.session.activeViewers(),
      approvals: this.session.approvals(),
    };
  }

  private changed(): void {
    const state = this.snapshot();
    events.emit("state", state);
    const names = state.viewers.map((viewer) => (viewer.control ? LABELS.controlling(viewer.deviceName) : viewer.deviceName));
    setTraySharing(names.length > 0 ? { summary: LABELS.sharing(names), stop: () => this.stopSharing() } : null);
    const approval = state.approvals[0];
    if (!approval) {
      this.announced = "";
      closeApprovalWindow();
      return;
    }
    openApprovalWindow(() => this.session.denyAll()).catch((error: unknown) => log.error(`the approval prompt failed: ${message(error)}`));
    if (this.announced === approval.id) return;
    this.announced = approval.id;
    const title = approval.kind === "control" ? LABELS.wantsToControl : LABELS.wantsToView;
    // The notification only points at the prompt; clicking it must not answer.
    showNotification({ id: NOTIFICATION_ID, title: LABELS.requestTitle, body: title(approval.deviceName, approval.sourceName) }, () => undefined);
  }

  /** Helpers rest once nobody controls the computer. */
  private restBackend(): void {
    if (!this.session.activeViewers().some((viewer) => viewer.control)) this.backend.dispose();
  }

  private watchedMain: Electron.BrowserWindow | null = null;

  /** Without a tray, closing the main window quits the app: do not let the hidden capture window keep sharing. */
  private endWithMainWindow(): void {
    const main = getWindow("main");
    if (!main || main === this.watchedMain) return;
    this.watchedMain = main;
    main.once("closed", () => {
      this.watchedMain = null;
      if (this.session.activeViewers().length > 0) this.stopSharing("the app window was closed");
      this.session.denyAll();
      this.capture.close();
    });
  }
}

let instance: RemoteDesktop | null = null;

export function remoteDesktop(): RemoteDesktop {
  instance ??= new RemoteDesktop();
  return instance;
}

export function startRemoteDesktop(): (() => void) | undefined {
  const context = mainContext();
  if (context.isTest || context.fixtures) return undefined;
  return remoteDesktop().start();
}
