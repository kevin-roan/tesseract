import { z } from "zod";
import {
  ADB_SERIAL_PATTERN,
  ANDROID_DEVICE_KINDS,
  ANDROID_KEYS,
  ANDROID_STREAM_ENCODINGS,
  ANDROID_TOUCH_ACTIONS,
  AVD_NAME_PATTERN,
  EMULATOR_ISOLATION_MODES,
  EMULATOR_PORT_RANGE,
  EMULATOR_SERIAL_PATTERN,
  EMULATOR_STATES,
  LIMITS,
} from "../constants";
import { AdbStreamIdSchema, TimestampSchema } from "./primitives";

export const EmulatorStateSchema = z.enum(EMULATOR_STATES);
export type EmulatorState = z.infer<typeof EmulatorStateSchema>;

export const EmulatorIsolationModeSchema = z.enum(EMULATOR_ISOLATION_MODES);
export type EmulatorIsolationMode = z.infer<typeof EmulatorIsolationModeSchema>;

/**
 * `managed: false` for an emulator the host daemon adopted rather than started;
 * `isolated: true` only for one running in its own network namespace (netns runtime dir).
 */
export const EmulatorInfoSchema = z.object({
  state: EmulatorStateSchema,
  avd: z.string().nullable(),
  serial: z.string().nullable(),
  managed: z.boolean(),
  isolated: z.boolean(),
  width: z.int().positive().nullable(),
  height: z.int().positive().nullable(),
  startedAt: TimestampSchema.nullable(),
  error: z.string().nullable(),
});
export type EmulatorInfo = z.infer<typeof EmulatorInfoSchema>;

/**
 * The host daemon's link to a controller. `local`: the automatic link to the direct-access controller on this computer
 * (used while no sandbox link is configured; `sandboxUrl` is the controller URL it found, null while none runs).
 */
export const AndroidLinkInfoSchema = z.object({
  configured: z.boolean(),
  sandboxUrl: z.string().nullable(),
  connected: z.boolean(),
  lastError: z.string().nullable(),
  local: z.boolean(),
});
export type AndroidLinkInfo = z.infer<typeof AndroidLinkInfoSchema>;

export const AdbSerialSchema = z.string().regex(ADB_SERIAL_PATTERN, "Invalid adb serial");

export const AndroidStreamEncodingSchema = z.enum(ANDROID_STREAM_ENCODINGS);
export type AndroidStreamEncoding = z.infer<typeof AndroidStreamEncodingSchema>;

/**
 * How the host streams an Android screen; a new screen session uses the settings current when it starts.
 * `maxSize` caps the viewer's own size (null: the viewer decides), `device` is the default adb serial (null: the host emulator).
 */
export const AndroidStreamSettingsSchema = z.object({
  encoding: AndroidStreamEncodingSchema,
  bitRate: z.int().min(LIMITS.minAndroidBitRate).max(LIMITS.maxAndroidBitRate),
  maxFps: z.int().min(1).max(LIMITS.maxAndroidFps),
  maxSize: z.int().min(LIMITS.minAndroidScreenSize).max(LIMITS.maxAndroidScreenSize).nullable(),
  keyFrameInterval: z.int().min(1).max(LIMITS.maxAndroidKeyFrameInterval),
  jpegQuality: z.int().min(LIMITS.minAndroidJpegQuality).max(LIMITS.maxAndroidJpegQuality),
  device: AdbSerialSchema.nullable(),
});
export type AndroidStreamSettings = z.infer<typeof AndroidStreamSettingsSchema>;

/** `PUT /v1/android/stream`: the fields to change. */
export const UpdateAndroidStreamSchema = AndroidStreamSettingsSchema.partial();
export type UpdateAndroidStream = z.infer<typeof UpdateAndroidStreamSchema>;

export const AndroidDeviceKindSchema = z.enum(ANDROID_DEVICE_KINDS);
export type AndroidDeviceKind = z.infer<typeof AndroidDeviceKindSchema>;

/** One line of the host's `adb devices -l`; only `state: "device"` can be streamed. `hostEmulator`: the emulator this daemon drives. */
export const AndroidDeviceSchema = z.object({
  serial: z.string(),
  state: z.string(),
  kind: AndroidDeviceKindSchema,
  model: z.string().nullable(),
  hostEmulator: z.boolean(),
});
export type AndroidDevice = z.infer<typeof AndroidDeviceSchema>;

/** `GET /v1/android` of the host daemon; a missing tool gives `available: false` and a `reason`. */
export const HostAndroidStatusSchema = z.object({
  available: z.boolean(),
  reason: z.string().nullable(),
  sdkRoot: z.string().nullable(),
  /** `TESSERACT_EMULATOR_ISOLATION` of the host daemon; `none` lets the guest reach the host network. */
  isolation: EmulatorIsolationModeSchema,
  avds: z.array(z.string()),
  scrcpy: z.boolean(),
  ffmpeg: z.boolean(),
  emulator: EmulatorInfoSchema,
  link: AndroidLinkInfoSchema,
  stream: AndroidStreamSettingsSchema,
  /** Every adb device the host sees; empty without adb. */
  devices: z.array(AndroidDeviceSchema),
});
export type HostAndroidStatus = z.infer<typeof HostAndroidStatusSchema>;

export const AvdNameSchema = z.string().regex(AVD_NAME_PATTERN, "Invalid AVD name");

export const StartEmulatorSchema = z.object({
  avd: AvdNameSchema,
  coldBoot: z.boolean().optional(),
  wipeData: z.boolean().optional(),
});
export type StartEmulator = z.infer<typeof StartEmulatorSchema>;

export const LinkSandboxSchema = z.object({
  sandboxUrl: z.url({ protocol: /^https?$/, error: "The sandbox URL must be an http or https URL" }).refine((value) => {
    const url = new URL(value);
    return url.username === "" && url.password === "" && url.hash === "";
  }, "The sandbox URL must not contain credentials or a fragment"),
  token: z.string().min(1),
});
export type LinkSandbox = z.infer<typeof LinkSandboxSchema>;

/** Host adb serial `emulator-<port>` of an emulator the host shares besides its own. */
export const SharedEmulatorSerialSchema = z.string().regex(EMULATOR_SERIAL_PATTERN, "Invalid emulator serial");

/** The console port of `emulator-<port>`, or null for any other serial or a port no emulator uses. */
export function emulatorConsolePort(serial: string): number | null {
  const match = EMULATOR_SERIAL_PATTERN.exec(serial);
  const port = match ? Number(match[1]) : Number.NaN;
  return port >= EMULATOR_PORT_RANGE.min && port <= EMULATOR_PORT_RANGE.max && port % 2 === 0 ? port : null;
}

/**
 * The sandbox loopback port tunnelled to a shared host emulator: right after the host emulator's tunnel port,
 * one per console port (`emulator-5554` → base + 1, `emulator-5556` → base + 2, …), so its adb serial is stable.
 */
export function sharedEmulatorTunnelPort(basePort: number, serial: string): number | null {
  const port = emulatorConsolePort(serial);
  return port === null ? null : basePort + 1 + (port - EMULATOR_PORT_RANGE.min) / 2;
}

/** An emulator running on the host outside the daemon, shared over the link (`TESSERACT_ANDROID_SHARE_EMULATORS`). */
export const SharedEmulatorSchema = z.object({
  serial: SharedEmulatorSerialSchema,
  model: z.string().nullable(),
});
export type SharedEmulator = z.infer<typeof SharedEmulatorSchema>;

/** A shared host emulator as the sandbox sees it: `adbSerial` is its tunnel `127.0.0.1:<port>` (its host serial on a local link). */
export const SandboxSharedEmulatorSchema = SharedEmulatorSchema.extend({
  adbSerial: z.string(),
  adbConnected: z.boolean(),
});
export type SandboxSharedEmulator = z.infer<typeof SandboxSharedEmulatorSchema>;

/**
 * `GET /v1/android` of the controller; `shared`: other host emulators tunnelled besides the host emulator. `local`: the
 * link comes from this computer (direct access, `runtime: "host"`): no tunnels, `adbSerial` and the shared emulators'
 * `adbSerial` are the host serials themselves (`emulator-5554`).
 */
export const SandboxAndroidStatusSchema = z.object({
  linked: z.boolean(),
  local: z.boolean(),
  hostId: z.string().nullable(),
  emulator: EmulatorInfoSchema.nullable(),
  adbSerial: z.string().nullable(),
  adbConnected: z.boolean(),
  shared: z.array(SandboxSharedEmulatorSchema),
});
export type SandboxAndroidStatus = z.infer<typeof SandboxAndroidStatusSchema>;

/** Host → sandbox text frames on `/v1/android/link`. */
export const AndroidLinkHostMessageSchema = z.discriminatedUnion("type", [
  /** `local`: the host daemon's automatic link to the direct-access controller on the same computer. */
  z.object({ type: z.literal("hello"), hostId: z.string(), version: z.string(), local: z.boolean().optional() }),
  z.object({ type: z.literal("emulator"), emulator: EmulatorInfoSchema }),
  /** The other emulators the host shares (on connect and on every change; empty when sharing is off). */
  z.object({ type: z.literal("devices"), devices: z.array(SharedEmulatorSchema).max(LIMITS.maxSharedEmulators) }),
  z.object({ type: z.literal("refuse"), streamId: AdbStreamIdSchema, message: z.string() }),
  z.object({ type: z.literal("pong") }),
  /** Answer to the sandbox's `start`: the emulator is running (or was already), or why it could not start. */
  z.object({ type: z.literal("started"), requestId: z.string().min(1).max(64), ok: z.boolean(), error: z.string().nullable() }),
]);
export type AndroidLinkHostMessage = z.infer<typeof AndroidLinkHostMessageSchema>;

/** Sandbox → host text frames on `/v1/android/link`. */
export const AndroidLinkSandboxMessageSchema = z.discriminatedUnion("type", [
  /** `device`: a shared emulator's host serial; missing for the host emulator. */
  z.object({ type: z.literal("open"), streamId: AdbStreamIdSchema, device: SharedEmulatorSerialSchema.optional() }),
  z.object({ type: z.literal("ping") }),
  /**
   * Start the host emulator (the last used AVD, else the first) when none runs, so a sandbox run (an agent's
   * `tesseract-controller run expo-android`) does not need the user to start it from the app. Answered by `started`.
   */
  z.object({ type: z.literal("start"), requestId: z.string().min(1).max(64) }),
]);
export type AndroidLinkSandboxMessage = z.infer<typeof AndroidLinkSandboxMessageSchema>;

export const AndroidKeySchema = z.enum(ANDROID_KEYS);
export type AndroidKey = z.infer<typeof AndroidKeySchema>;

const ScreenSizeSchema = z.int().positive();
const ScreenPointSchema = {
  x: z.number(),
  y: z.number(),
  width: ScreenSizeSchema,
  height: ScreenSizeSchema,
};
const ScrollSchema = z.number().min(-LIMITS.maxAndroidScroll).max(LIMITS.maxAndroidScroll);

/** Client → daemon text frames on `/v1/android/screen`; `x,y` are in the client's `width × height` space. */
export const AndroidScreenClientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("touch"),
    action: z.enum(ANDROID_TOUCH_ACTIONS),
    pointerId: z.int().min(0).max(LIMITS.maxAndroidPointerId),
    ...ScreenPointSchema,
    pressure: z.number().min(0).max(1),
  }),
  z.object({ type: z.literal("scroll"), ...ScreenPointSchema, hscroll: ScrollSchema, vscroll: ScrollSchema }),
  z.object({ type: z.literal("key"), key: AndroidKeySchema }),
  /** At most 300 characters; the host truncates to scrcpy's limit of 300 UTF-8 bytes. */
  z.object({ type: z.literal("text"), text: z.string().min(1).max(LIMITS.maxAndroidTextLength) }),
  z.object({ type: z.literal("rotate") }),
]);
export type AndroidScreenClientMessage = z.infer<typeof AndroidScreenClientMessageSchema>;

/**
 * Daemon → client text frames on `/v1/android/screen`. Video is binary: with `codec: "mjpeg"` one JPEG per message,
 * with `codec: "h264"` one flags byte (`ANDROID_H264_FLAGS`) followed by an Annex B access unit.
 */
export const AndroidScreenServerMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("meta"), deviceName: z.string(), codec: AndroidStreamEncodingSchema, width: ScreenSizeSchema, height: ScreenSizeSchema }),
  z.object({ type: z.literal("size"), width: ScreenSizeSchema, height: ScreenSizeSchema }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type AndroidScreenServerMessage = z.infer<typeof AndroidScreenServerMessageSchema>;

export const AndroidScreenQuerySchema = z.object({
  ticket: z.string().min(1),
  maxSize: z.coerce.number<string | number | undefined>().int().min(1).max(LIMITS.maxAndroidScreenSize).optional(),
  /** The device to stream; the stream settings' `device` (or the host emulator) when missing. */
  serial: AdbSerialSchema.optional(),
  /** `h264` when the viewer can decode H.264; the host falls back to JPEG otherwise. */
  codec: AndroidStreamEncodingSchema.optional(),
});
export type AndroidScreenQuery = z.infer<typeof AndroidScreenQuerySchema>;

export const HOST_TOOLCHAIN_SOURCES = ["settings", "env", "detected"] as const;
export const HostToolchainSourceSchema = z.enum(HOST_TOOLCHAIN_SOURCES);
export type HostToolchainSource = z.infer<typeof HostToolchainSourceSchema>;

/** A folder the host found that could be the Android SDK or the JDK; `label` says where it came from. */
export const HostToolchainCandidateSchema = z.object({
  path: z.string(),
  label: z.string(),
  usable: z.boolean(),
});
export type HostToolchainCandidate = z.infer<typeof HostToolchainCandidateSchema>;

/**
 * `GET /v1/android/toolchain`: the Android SDK and JDK the host's terminals, Claude Code on the host and the
 * emulator use. `configured` is what was saved through `PUT` (null: automatic); `path` is the one in effect.
 */
export const HostToolchainSchema = z.object({
  platform: z.string(),
  android: z.object({
    configured: z.string().nullable(),
    path: z.string().nullable(),
    source: HostToolchainSourceSchema.nullable(),
    adb: z.string().nullable(),
    emulator: z.string().nullable(),
    candidates: z.array(HostToolchainCandidateSchema),
  }),
  java: z.object({
    configured: z.string().nullable(),
    path: z.string().nullable(),
    source: HostToolchainSourceSchema.nullable(),
    candidates: z.array(HostToolchainCandidateSchema),
  }),
});
export type HostToolchain = z.infer<typeof HostToolchainSchema>;

const ToolchainPathSchema = z
  .string()
  .trim()
  .min(1)
  .max(1024)
  .refine((value) => value.startsWith("/") || /^[A-Za-z]:[\\/]/.test(value), "The folder must be an absolute path");

/** `PUT /v1/android/toolchain`: an absolute folder, or null to go back to automatic. Omitted fields stay. */
export const UpdateHostToolchainSchema = z.object({
  androidSdkRoot: ToolchainPathSchema.nullable().optional(),
  javaHome: ToolchainPathSchema.nullable().optional(),
});
export type UpdateHostToolchain = z.infer<typeof UpdateHostToolchainSchema>;
