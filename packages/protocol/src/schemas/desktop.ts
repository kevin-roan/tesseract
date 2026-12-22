import { z } from "zod";
import { DESKTOP_BUTTONS, DESKTOP_CODECS, DESKTOP_KEYS, DESKTOP_LIMITS, DESKTOP_MODIFIERS, DESKTOP_POLICIES, DESKTOP_SOURCE_KINDS, DESKTOP_VIEW_STATES } from "../desktop-constants";

/**
 * Remote desktop: the phone views and drives this computer's real screens and windows.
 *
 * Three parties, one broker:
 * - publisher: the desktop app (Electron) on the computer. It captures (desktopCapturer), encodes (WebCodecs) and
 *   injects input (native helper in the main process). It is the authority for approvals.
 * - daemon: the host shell daemon (`tesseract-controller host serve`). It brokers: relays the source list, the
 *   approval requests and the video (fan-out), and forwards input only from viewers the publisher granted control.
 * - viewer: the phone's `/ui/desktop` page (in a WebView), one socket per viewed source.
 *
 * Video is never stored and travels phone ⇄ daemon over the existing tailnet connection (TLS/WireGuard), the same
 * path as the Android and iOS screens (no WebRTC, no STUN/TURN, no public relay).
 */

export {
  DESKTOP_SOURCE_KINDS,
  DESKTOP_CODECS,
  DESKTOP_FRAME_FLAGS,
  DESKTOP_POLICIES,
  DESKTOP_MODIFIERS,
  DESKTOP_BUTTONS,
  DESKTOP_KEYS,
  DESKTOP_VIEW_STATES,
  DESKTOP_LIMITS,
  type DesktopSourceKind,
  type DesktopCodec,
  type DesktopPolicy,
  type DesktopModifier,
  type DesktopButton,
  type DesktopKey,
  type DesktopViewState,
} from "../desktop-constants";

const SourceIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^(screen|window):[A-Za-z0-9:_.-]+$/);

/** Normalised position in the captured source: 0..1 from its top-left corner, after letterboxing is removed. */
const PointSchema = { x: z.number().min(0).max(1), y: z.number().min(0).max(1) };

export const DesktopSourceSchema = z.object({
  /** desktopCapturer id (`screen:<n>:0`, `window:<native id>:0`). */
  id: SourceIdSchema,
  kind: z.enum(DESKTOP_SOURCE_KINDS),
  name: z.string().max(DESKTOP_LIMITS.maxSourceNameLength),
  /** The owning application for windows when known. */
  appName: z.string().max(DESKTOP_LIMITS.maxSourceNameLength).nullable(),
  /** Pixel size when known (screens always, windows when the platform reports it). */
  width: z.int().positive().nullable(),
  height: z.int().positive().nullable(),
  primary: z.boolean(),
  /** A JPEG thumbnail is available at `GET /v1/desktop/sources/:id/thumbnail`. */
  thumbnail: z.boolean(),
});
export type DesktopSource = z.infer<typeof DesktopSourceSchema>;

export const DesktopCapabilitiesSchema = z.object({
  /** Individual windows can be listed (false on Wayland, where the portal picker chooses). */
  windows: z.boolean(),
  /** Input injection works; `inputReason` says why not (missing helper, macOS Accessibility, Wayland, …). */
  input: z.boolean(),
  inputReason: z.string().nullable(),
  /** Capture works; `captureReason` says why not (macOS Screen Recording permission, …). */
  capture: z.boolean(),
  captureReason: z.string().nullable(),
  codecs: z.array(z.enum(DESKTOP_CODECS)).min(1),
});
export type DesktopCapabilities = z.infer<typeof DesktopCapabilitiesSchema>;

export const DesktopPublisherInfoSchema = z.object({
  deviceName: z.string().max(DESKTOP_LIMITS.maxSourceNameLength),
  platform: z.enum(["linux", "darwin", "win32"]),
  /** Linux only: `x11` or `wayland`; null elsewhere. */
  displayServer: z.enum(["x11", "wayland"]).nullable(),
  appVersion: z.string().max(64),
  capabilities: DesktopCapabilitiesSchema,
  policy: z.enum(DESKTOP_POLICIES),
});
export type DesktopPublisherInfo = z.infer<typeof DesktopPublisherInfoSchema>;

/** `GET /v1/desktop` (session auth). */
export const DesktopStatusSchema = z.object({
  /** A publisher is connected and its policy is not `off`. */
  available: z.boolean(),
  /** Why not available (desktop app not running, sharing turned off, …); null when available. */
  reason: z.string().nullable(),
  publisher: DesktopPublisherInfoSchema.nullable(),
  sources: z.array(DesktopSourceSchema).max(DESKTOP_LIMITS.maxSources),
  /** Viewing sessions open right now (all devices). */
  activeViewers: z.int().min(0),
});
export type DesktopStatus = z.infer<typeof DesktopStatusSchema>;

/** One input event from a viewer; coordinates are normalised within the viewed source. */
export const DesktopInputEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("move"), ...PointSchema }),
  z.object({ type: z.literal("button"), action: z.enum(["down", "up"]), button: z.enum(DESKTOP_BUTTONS), ...PointSchema }),
  /**
   * One click; `count` is its place in a multi-click (macOS click state): a double tap sends `count: 1` at once, then
   * `count: 2` for the second tap. Inject a single click per message, never `count` clicks.
   */
  z.object({ type: z.literal("click"), button: z.enum(DESKTOP_BUTTONS), count: z.int().min(1).max(3), ...PointSchema }),
  /** Wheel notches; positive `dy` scrolls content down (wheel towards the user), positive `dx` right. */
  z.object({
    type: z.literal("scroll"),
    ...PointSchema,
    dx: z.number().min(-DESKTOP_LIMITS.maxScroll).max(DESKTOP_LIMITS.maxScroll),
    dy: z.number().min(-DESKTOP_LIMITS.maxScroll).max(DESKTOP_LIMITS.maxScroll),
  }),
  /** `press` = down + up. Modifiers are held around it. */
  z.object({
    type: z.literal("key"),
    key: z.enum(DESKTOP_KEYS),
    action: z.enum(["press", "down", "up"]),
    modifiers: z.array(z.enum(DESKTOP_MODIFIERS)).max(4),
  }),
  z.object({ type: z.literal("text"), text: z.string().min(1).max(DESKTOP_LIMITS.maxTextLength) }),
]);
export type DesktopInputEvent = z.infer<typeof DesktopInputEventSchema>;

/** `WS /v1/desktop/view` query (validated before the ticket is consumed). */
export const DesktopViewQuerySchema = z.object({
  ticket: z.string().min(1),
  source: SourceIdSchema,
  codec: z.enum(DESKTOP_CODECS).optional(),
  maxSize: z.coerce.number<string | number | undefined>().int().min(DESKTOP_LIMITS.minMaxSize).max(DESKTOP_LIMITS.maxMaxSize).optional(),
  maxFps: z.coerce.number<string | number | undefined>().int().min(DESKTOP_LIMITS.minFps).max(DESKTOP_LIMITS.maxFps).optional(),
  /** Ask for control together with viewing ("1"); otherwise view-only until `request-control`. */
  control: z.enum(["0", "1"]).optional(),
});
export type DesktopViewQuery = z.infer<typeof DesktopViewQuerySchema>;

/** Viewer → daemon text frames on `/v1/desktop/view`. */
export const DesktopViewerMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("input"), event: DesktopInputEventSchema }),
  z.object({ type: z.literal("request-control") }),
  z.object({ type: z.literal("release-control") }),
  /** Ask for a key frame (decoder reset). */
  z.object({ type: z.literal("key-frame") }),
]);
export type DesktopViewerMessage = z.infer<typeof DesktopViewerMessageSchema>;

/** Daemon → viewer text frames on `/v1/desktop/view`. Binary frames are video exactly as on `/v1/android/screen`. */
export const DesktopViewServerMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("state"),
    state: z.enum(DESKTOP_VIEW_STATES),
    /** The viewer may send input. */
    control: z.boolean(),
    /** A control request is waiting for the desktop user. */
    controlPending: z.boolean(),
    message: z.string().nullable(),
  }),
  z.object({
    type: z.literal("meta"),
    source: DesktopSourceSchema,
    codec: z.enum(DESKTOP_CODECS),
    width: z.int().positive(),
    height: z.int().positive(),
    deviceName: z.string(),
    /** Input works on this computer (see `DesktopCapabilities.inputReason`). */
    input: z.boolean(),
    inputReason: z.string().nullable(),
  }),
  z.object({ type: z.literal("size"), width: z.int().positive(), height: z.int().positive() }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type DesktopViewServerMessage = z.infer<typeof DesktopViewServerMessageSchema>;

const ViewerIdSchema = z.string().min(1).max(64);
const StreamIdSchema = z.int().min(0).max(255);

export const DesktopViewerInfoSchema = z.object({
  viewerId: ViewerIdSchema,
  /** The paired phone (device token id, or `host` for the host token) and its name when known. */
  deviceId: z.string().max(128),
  deviceName: z.string().max(DESKTOP_LIMITS.maxSourceNameLength),
  /** Tailnet address the viewer connected from (as seen by the daemon). */
  address: z.string().max(128).nullable(),
});
export type DesktopViewerInfo = z.infer<typeof DesktopViewerInfoSchema>;

/** Publisher (desktop app) → daemon text frames on `/v1/desktop/publish`. */
export const DesktopPublisherMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello"), info: DesktopPublisherInfoSchema }),
  /** Updated capabilities or policy (Settings changed, permission granted). */
  z.object({ type: z.literal("info"), info: DesktopPublisherInfoSchema }),
  /** The current sources, after `list-sources` or when they change. Thumbnails follow as `thumbnail` + binary. */
  z.object({ type: z.literal("sources"), sources: z.array(DesktopSourceSchema).max(DESKTOP_LIMITS.maxSources) }),
  /** The next binary message is this source's JPEG thumbnail. */
  z.object({ type: z.literal("thumbnail"), sourceId: SourceIdSchema }),
  /**
   * The desktop user's (or policy's) answer for a viewer, and any later change: `view: false` ends the viewer,
   * `control: false` revokes control at once.
   */
  z.object({ type: z.literal("decision"), viewerId: ViewerIdSchema, view: z.boolean(), control: z.boolean(), message: z.string().max(200).nullable() }),
  /** A stream started or changed size. Binary video for it follows, prefixed with its `streamId` byte. */
  z.object({ type: z.literal("stream"), streamId: StreamIdSchema, codec: z.enum(DESKTOP_CODECS), width: z.int().positive(), height: z.int().positive() }),
  /** The stream ended on the desktop (window closed, screen gone, capture failed, sharing stopped). */
  z.object({ type: z.literal("stream-ended"), streamId: StreamIdSchema, reason: z.enum(["source-gone", "stopped", "error"]), message: z.string().max(200).nullable() }),
  /** The desktop user pressed "Stop sharing": every viewer ends. */
  z.object({ type: z.literal("stop-all") }),
  z.object({ type: z.literal("pong") }),
]);
export type DesktopPublisherMessage = z.infer<typeof DesktopPublisherMessageSchema>;

/** Daemon → publisher text frames on `/v1/desktop/publish`. */
export const DesktopDaemonMessageSchema = z.discriminatedUnion("type", [
  /** Send `sources` (and thumbnails when `thumbnails`). */
  z.object({ type: z.literal("list-sources"), thumbnails: z.boolean() }),
  /** A viewer wants to view `sourceId` (and control when `control`): ask the desktop user unless the policy allows it. */
  z.object({ type: z.literal("request"), viewer: DesktopViewerInfoSchema, sourceId: SourceIdSchema, control: z.boolean() }),
  /** A viewing viewer asks for control. */
  z.object({ type: z.literal("control-request"), viewerId: ViewerIdSchema }),
  /** A viewer gave up control, or (`leaving`) its socket closed while it held or awaited control; `viewer-left` follows. */
  z.object({ type: z.literal("control-released"), viewerId: ViewerIdSchema, leaving: z.boolean().optional() }),
  z.object({ type: z.literal("viewer-left"), viewerId: ViewerIdSchema }),
  /** Start capturing `sourceId` into `streamId` (one stream per source and codec, shared by its viewers). */
  z.object({
    type: z.literal("start-stream"),
    streamId: StreamIdSchema,
    sourceId: SourceIdSchema,
    codec: z.enum(DESKTOP_CODECS),
    maxSize: z.int().min(DESKTOP_LIMITS.minMaxSize).max(DESKTOP_LIMITS.maxMaxSize),
    maxFps: z.int().min(DESKTOP_LIMITS.minFps).max(DESKTOP_LIMITS.maxFps),
    bitRate: z.int().min(DESKTOP_LIMITS.minBitRate).max(DESKTOP_LIMITS.maxBitRate),
  }),
  z.object({ type: z.literal("stop-stream"), streamId: StreamIdSchema }),
  /** A viewer joined or fell behind: send a key frame (with its config) soon. */
  z.object({ type: z.literal("key-frame"), streamId: StreamIdSchema }),
  /** Adapt to the slowest viewer's congestion (viewers skipping frames → lower; drained → back up). */
  z.object({
    type: z.literal("tune"),
    streamId: StreamIdSchema,
    bitRate: z.int().min(DESKTOP_LIMITS.minBitRate).max(DESKTOP_LIMITS.maxBitRate),
    maxFps: z.int().min(DESKTOP_LIMITS.minFps).max(DESKTOP_LIMITS.maxFps),
  }),
  /** Input from a viewer the publisher granted control; the publisher checks the grant again before injecting. */
  z.object({ type: z.literal("input"), viewerId: ViewerIdSchema, streamId: StreamIdSchema, sourceId: SourceIdSchema, event: DesktopInputEventSchema }),
  z.object({ type: z.literal("ping") }),
]);
export type DesktopDaemonMessage = z.infer<typeof DesktopDaemonMessageSchema>;

/**
 * Publisher → daemon binary: `u8 streamId, u8 flags (DESKTOP_FRAME_FLAGS), payload` (H.264 Annex B access unit with
 * the SPS/PPS sent alone as a `config` message before each key frame that changes them, or one JPEG). Also
 * `thumbnail` payloads: the binary right after a `thumbnail` text message is the raw JPEG (no prefix).
 * Daemon → viewer binary: H.264 → `u8 flags, Annex B` (as `/v1/android/screen`), JPEG → the JPEG bytes.
 */
export const DESKTOP_BINARY_HEADER_BYTES = 2;

export const DesktopPublishQuerySchema = z.object({ ticket: z.string().min(1) });
export type DesktopPublishQuery = z.infer<typeof DesktopPublishQuerySchema>;

/** One line of the daemon's audit log (`GET /v1/desktop/audit`, host token only). */
export const DesktopAuditEntrySchema = z.object({
  at: z.string(),
  event: z.enum([
    "publisher-connected",
    "publisher-disconnected",
    "view-requested",
    "view-granted",
    "view-denied",
    "control-requested",
    "control-granted",
    "control-denied",
    "control-revoked",
    "control-released",
    "viewer-left",
    "stop-all",
    "input-throttled",
    "input-rejected",
  ]),
  viewerId: z.string().nullable(),
  deviceId: z.string().nullable(),
  deviceName: z.string().nullable(),
  sourceId: z.string().nullable(),
  address: z.string().nullable(),
  detail: z.string().nullable(),
});
export type DesktopAuditEntry = z.infer<typeof DesktopAuditEntrySchema>;
