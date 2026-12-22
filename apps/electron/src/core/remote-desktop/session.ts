import { DESKTOP_LIMITS, type DesktopDaemonMessage, type DesktopInputEvent, type DesktopPolicy, type DesktopPublisherMessage, type DesktopSource, type DesktopViewerInfo } from "@tesseract/protocol";
import type { CaptureStart, RemoteDesktopAnswer, RemoteDesktopApproval, RemoteDesktopApprovalKind, RemoteDesktopViewer } from "../../shared/contracts/remoteDesktop";
import { GRANT_MEMORY_MS } from "./constants";
import { REMOTE_DESKTOP_LABELS as LABELS } from "./labels";
import { controlVerdict, viewVerdict } from "./policy";

type SessionMessage = Exclude<DesktopDaemonMessage, { type: "ping" | "list-sources" }>;
type Request = Extract<DesktopDaemonMessage, { type: "request" }>;
type StartStream = Extract<DesktopDaemonMessage, { type: "start-stream" }>;

export type CaptureRequest = Omit<CaptureStart, "captureId"> & { sourceId: string };

export interface SessionDeps {
  send(message: DesktopPublisherMessage): void;
  policy(): DesktopPolicy;
  /** Null when input can be injected, else why not. */
  inputProblem(): string | null;
  /** The published source, looked up again when it is not known yet. */
  source(sourceId: string): Promise<DesktopSource | null>;
  /** Gets capture ready (window up, codecs known) before a viewer is let in. */
  prepare(): Promise<void>;
  capture: {
    start(request: CaptureRequest): void;
    stop(streamId: number): void;
    keyFrame(streamId: number): void;
    tune(streamId: number, bitRate: number, maxFps: number): void;
  };
  input: {
    inject(viewerId: string, sourceId: string, event: DesktopInputEvent): void;
    release(viewerId: string): void;
  };
  audit(line: string): void;
  onChange(): void;
}

interface Viewer {
  info: DesktopViewerInfo;
  sourceId: string;
  sourceName: string;
  view: boolean;
  control: boolean;
  /** When the desktop user granted viewing; a resumed session keeps the first grant's time. */
  grantedAt: number;
  /** Ends a session that was granted for a limited time (policy `ask`). */
  expiry: ReturnType<typeof setTimeout> | null;
}

/** What a viewer held when it disconnected, for the phone that comes back as a new viewer. */
interface RememberedGrant {
  deviceId: string;
  control: boolean;
  grantedAt: number;
  until: number;
}

interface PendingApproval {
  approval: RemoteDesktopApproval;
  viewer: Viewer;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * The desktop side of every viewing session: applies the policy, asks the user, and is the last gate before input.
 * It holds the grants itself, so nothing the daemon sends can widen them.
 */
export class DesktopSession {
  private readonly viewers = new Map<string, Viewer>();
  private readonly pending = new Map<string, PendingApproval>();
  private readonly streams = new Map<number, string>();
  /** In memory only; a grant is used once and never gives more than the viewer held. */
  private readonly remembered = new Map<string, RememberedGrant>();
  private nextApproval = 1;

  constructor(private readonly deps: SessionDeps) {}

  handle(message: SessionMessage): void {
    switch (message.type) {
      case "request":
        void this.request(message);
        return;
      case "control-request":
        this.controlRequest(message.viewerId);
        return;
      case "control-released":
        this.controlReleased(message.viewerId, message.leaving === true);
        return;
      case "viewer-left":
        this.left(message.viewerId, true);
        return;
      case "start-stream":
        this.startStream(message);
        return;
      case "stop-stream":
        this.stopStream(message.streamId);
        return;
      case "key-frame":
        if (this.streams.has(message.streamId)) this.deps.capture.keyFrame(message.streamId);
        return;
      case "tune":
        if (this.streams.has(message.streamId)) this.deps.capture.tune(message.streamId, message.bitRate, message.maxFps);
        return;
      case "input":
        if (this.streams.get(message.streamId) !== message.sourceId) return;
        if (this.viewers.get(message.viewerId)?.sourceId !== message.sourceId || !this.mayControl(message.viewerId)) return;
        this.deps.input.inject(message.viewerId, message.sourceId, message.event);
        return;
    }
  }

  /**
   * Whether a viewer's input may reach this computer now. Nobody's does while an approval prompt is open: a device
   * controlling the screen could otherwise click "Allow" for itself or another one.
   */
  mayControl(viewerId: string): boolean {
    const viewer = this.viewers.get(viewerId);
    return viewer !== undefined && viewer.view && viewer.control && this.pending.size === 0 && this.deps.policy() !== "off";
  }

  activeViewers(): RemoteDesktopViewer[] {
    return [...this.viewers.entries()]
      .filter(([, viewer]) => viewer.view)
      .map(([viewerId, viewer]) => ({
        viewerId,
        deviceName: viewer.info.deviceName,
        address: viewer.info.address,
        sourceName: viewer.sourceName,
        control: viewer.control,
      }));
  }

  approvals(): RemoteDesktopApproval[] {
    return [...this.pending.values()].map((entry) => entry.approval);
  }

  hasStream(streamId: number): boolean {
    return this.streams.has(streamId);
  }

  answer(approvalId: string, answer: RemoteDesktopAnswer, message: string | null = null): void {
    const entry = this.take(approvalId);
    if (!entry) return;
    const { viewer, approval } = entry;
    const control = answer === "control" && approval.control;
    if (answer === "deny") this.forgetGrants(viewer.info.deviceId);
    if (approval.kind === "control") this.decide(viewer, true, control, control ? null : (message ?? LABELS.controlDenied));
    else if (answer === "deny") this.decide(viewer, false, false, message ?? LABELS.viewDenied);
    else void this.admit(viewer, control, approval.control && !control ? LABELS.controlDenied : null);
    this.deps.onChange();
  }

  denyAll(): void {
    for (const id of [...this.pending.keys()]) this.answer(id, "deny");
  }

  revokeControl(viewerId: string): void {
    const viewer = this.viewers.get(viewerId);
    if (!viewer) return;
    for (const grant of this.remembered.values()) if (grant.deviceId === viewer.info.deviceId) grant.control = false;
    if (!viewer.control) return;
    this.decide(viewer, true, false, LABELS.controlRevoked);
    this.deps.onChange();
  }

  stopAll(reason: string): void {
    this.deps.audit(`sharing stopped: ${reason}`);
    this.deps.send({ type: "stop-all" });
    this.reset();
  }

  /** The remembered grants belong to the policy they were given under. */
  policyChanged(): void {
    this.remembered.clear();
  }

  /** Forgets every grant and stops capturing (also when the daemon connection is lost). */
  reset(): void {
    for (const entry of this.pending.values()) clearTimeout(entry.timer);
    this.pending.clear();
    this.remembered.clear();
    const viewers = [...this.viewers.values()];
    this.viewers.clear();
    for (const viewer of viewers) {
      this.clearExpiry(viewer);
      if (viewer.control) this.deps.input.release(viewer.info.viewerId);
    }
    for (const streamId of [...this.streams.keys()]) this.stopStream(streamId);
    this.deps.onChange();
  }

  streamEnded(streamId: number, reason: "source-gone" | "stopped" | "error", message: string | null): void {
    if (!this.streams.delete(streamId)) return;
    this.deps.send({ type: "stream-ended", streamId, reason, message: message?.slice(0, 200) ?? null });
  }

  private describe(viewer: Viewer): string {
    const { deviceName, deviceId, address, viewerId } = viewer.info;
    return `${JSON.stringify(deviceName)} (device ${deviceId}, ${address ?? "unknown address"}, viewer ${viewerId}) on ${viewer.sourceId}`;
  }

  private current(viewer: Viewer): boolean {
    return this.viewers.get(viewer.info.viewerId) === viewer;
  }

  private async request(message: Request): Promise<void> {
    this.left(message.viewer.viewerId, false);
    const viewer: Viewer = { info: message.viewer, sourceId: message.sourceId, sourceName: message.sourceId, view: false, control: false, grantedAt: 0, expiry: null };
    this.viewers.set(message.viewer.viewerId, viewer);
    if (viewVerdict(this.deps.policy()) === "deny") {
      this.decide(viewer, false, false, LABELS.sharingOff);
      return;
    }
    const source = await this.deps.source(message.sourceId).catch(() => null);
    if (!this.current(viewer)) return;
    if (!source) {
      this.decide(viewer, false, false, LABELS.sourceGone);
      return;
    }
    viewer.sourceName = source.name;
    // Everything slow happens before anything is decided, so a revoke or a policy change in between still counts.
    if (viewVerdict(this.deps.policy()) !== "ask" || this.remembered.has(this.grantKey(viewer))) await this.deps.prepare().catch(() => undefined);
    if (!this.current(viewer)) return;
    const verdict = viewVerdict(this.deps.policy());
    const problem = this.deps.inputProblem();
    const control = message.control ? controlVerdict(this.deps.policy(), problem === null) : null;
    const resumed = verdict === "deny" ? null : this.recall(viewer);
    if (resumed) {
      const resumeControl = resumed.control && message.control && control !== "deny";
      this.deps.audit(`resumed: ${this.describe(viewer)}`);
      this.grant(viewer, resumeControl, control === "deny" ? problem : null, resumed.grantedAt);
      if (message.control && !resumeControl && control !== "deny") this.controlRequest(viewer.info.viewerId);
    } else if (verdict === "deny") this.decide(viewer, false, false, LABELS.sharingOff);
    else if (verdict === "ask") this.ask(viewer, "view", source.kind, message.control && control !== "deny");
    else {
      this.grant(viewer, control === "allow", control === "deny" ? problem : null, this.now());
      if (control === "ask") this.ask(viewer, "control", source.kind, true);
    }
    this.deps.onChange();
  }

  private controlRequest(viewerId: string): void {
    const viewer = this.viewers.get(viewerId);
    if (!viewer?.view || viewer.control) return;
    if ([...this.pending.values()].some((entry) => entry.viewer === viewer)) return;
    const problem = this.deps.inputProblem();
    const verdict = controlVerdict(this.deps.policy(), problem === null);
    if (verdict === "ask") this.ask(viewer, "control", viewer.sourceId.startsWith("window:") ? "window" : "screen", true);
    else {
      this.decide(viewer, true, verdict === "allow", verdict === "allow" ? null : (problem ?? LABELS.controlDenied));
      this.deps.onChange();
    }
  }

  /** `leaving`: the socket closed, so `viewer-left` follows and still has to see that control was held. */
  private controlReleased(viewerId: string, leaving: boolean): void {
    const viewer = this.viewers.get(viewerId);
    if (!viewer) return;
    for (const [id, entry] of this.pending) if (entry.viewer === viewer && entry.approval.kind === "control") this.take(id);
    if (leaving) return;
    if (viewer.control) {
      viewer.control = false;
      this.deps.input.release(viewerId);
      this.deps.audit(`control released: ${this.describe(viewer)}`);
    }
    this.deps.onChange();
  }

  private left(viewerId: string, remember: boolean): void {
    const viewer = this.viewers.get(viewerId);
    if (!viewer) return;
    if (remember && viewer.view) this.remember(viewer);
    this.forget(viewer);
    this.deps.audit(`viewer left: ${this.describe(viewer)}`);
    this.deps.onChange();
  }

  private grantKey(viewer: Viewer): string {
    return JSON.stringify([viewer.info.deviceId, viewer.info.address, viewer.sourceId]);
  }

  private remember(viewer: Viewer): void {
    const now = this.now();
    for (const [key, grant] of this.remembered) if (grant.until <= now) this.remembered.delete(key);
    this.remembered.set(this.grantKey(viewer), {
      deviceId: viewer.info.deviceId,
      control: viewer.control,
      grantedAt: viewer.grantedAt,
      until: Math.min(now + GRANT_MEMORY_MS, viewer.grantedAt + DESKTOP_LIMITS.sessionTtlMs),
    });
  }

  private recall(viewer: Viewer): RememberedGrant | null {
    const key = this.grantKey(viewer);
    const grant = this.remembered.get(key);
    this.remembered.delete(key);
    return grant && this.now() < grant.until ? grant : null;
  }

  private forgetGrants(deviceId: string): void {
    for (const [key, grant] of this.remembered) if (grant.deviceId === deviceId) this.remembered.delete(key);
  }

  private now(): number {
    return Date.now();
  }

  private clearExpiry(viewer: Viewer): void {
    if (viewer.expiry) clearTimeout(viewer.expiry);
    viewer.expiry = null;
  }

  private forget(viewer: Viewer): void {
    this.clearExpiry(viewer);
    for (const [id, entry] of this.pending) if (entry.viewer === viewer) this.take(id);
    this.viewers.delete(viewer.info.viewerId);
    if (viewer.control) this.deps.input.release(viewer.info.viewerId);
    viewer.control = false;
    viewer.view = false;
  }

  private take(approvalId: string): PendingApproval | null {
    const entry = this.pending.get(approvalId);
    if (!entry) return null;
    clearTimeout(entry.timer);
    this.pending.delete(approvalId);
    return entry;
  }

  private ask(viewer: Viewer, kind: RemoteDesktopApprovalKind, sourceKind: DesktopSource["kind"], control: boolean): void {
    const id = `approval-${this.nextApproval++}`;
    // Input is held back while the prompt is open, including the "up" of anything still pressed.
    for (const [viewerId, entry] of this.viewers) if (entry.control) this.deps.input.release(viewerId);
    const { deviceName, address } = viewer.info;
    const timer = setTimeout(() => this.answer(id, "deny", LABELS.timeout), DESKTOP_LIMITS.approvalTimeoutMs);
    timer.unref?.();
    this.pending.set(id, {
      viewer,
      timer,
      approval: { id, kind, deviceName, address, sourceName: viewer.sourceName, sourceKind, control, expiresAt: Date.now() + DESKTOP_LIMITS.approvalTimeoutMs },
    });
    this.deps.audit(`${kind} requested: ${this.describe(viewer)}`);
    this.deps.onChange();
  }

  private async admit(viewer: Viewer, control: boolean, message: string | null): Promise<void> {
    await this.deps.prepare().catch(() => undefined);
    if (this.current(viewer)) this.grant(viewer, control, message, this.now());
  }

  private grant(viewer: Viewer, control: boolean, message: string | null, grantedAt: number): void {
    if (this.deps.policy() === "off") this.decide(viewer, false, false, LABELS.sharingOff);
    else {
      viewer.grantedAt = grantedAt;
      if (this.deps.policy() === "ask") {
        // The daemon counts from this admission; a resumed session must not outlive its first grant.
        viewer.expiry = setTimeout(() => {
          this.decide(viewer, false, false, LABELS.expired);
          this.deps.onChange();
        }, Math.max(0, grantedAt + DESKTOP_LIMITS.sessionTtlMs - this.now()));
        viewer.expiry.unref?.();
      }
      this.decide(viewer, true, control, message);
    }
    this.deps.onChange();
  }

  private decide(viewer: Viewer, view: boolean, control: boolean, message: string | null): void {
    const { viewerId } = viewer.info;
    const lostControl = viewer.control && !control;
    viewer.view = view;
    viewer.control = view && control;
    if (lostControl) this.deps.input.release(viewerId);
    this.deps.audit(`${view ? (control ? "view and control" : "view only") : "denied"}: ${this.describe(viewer)}${message ? ` (${message})` : ""}`);
    this.deps.send({ type: "decision", viewerId, view, control: view && control, message: message?.slice(0, 200) ?? null });
    if (!view) this.forget(viewer);
  }

  private startStream(message: StartStream): void {
    const { type: _type, ...request } = message;
    this.stopStream(message.streamId);
    this.streams.set(message.streamId, message.sourceId);
    if (![...this.viewers.values()].some((viewer) => viewer.view && viewer.sourceId === message.sourceId)) {
      this.streamEnded(message.streamId, "error", LABELS.notAllowed);
      return;
    }
    this.deps.capture.start(request);
  }

  private stopStream(streamId: number): void {
    if (this.streams.delete(streamId)) this.deps.capture.stop(streamId);
  }
}
