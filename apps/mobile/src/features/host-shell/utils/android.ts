import {
  LIMITS,
  type AndroidDevice,
  type AndroidLinkInfo,
  type EmulatorInfo,
  type EmulatorState,
  type HostAndroidStatus,
} from "@tesseract/protocol";

import type { Tone } from "@/lib/tone";

import { ANDROID_LINK_POLL_INTERVAL_MS, ANDROID_POLL_INTERVAL_MS, ANDROID_SCREEN_MAX_SIZE } from "./constants";
import { ANDROID_COPY } from "./content";

const EMULATOR_TONES: Record<EmulatorState, Tone> = {
  unavailable: "neutral",
  stopped: "neutral",
  starting: "info",
  running: "success",
  stopping: "warning",
  failed: "danger",
};

export const emulatorTone = (state: EmulatorState): Tone => EMULATOR_TONES[state];

export const isEmulatorTransitioning = (state: EmulatorState): boolean => state === "starting" || state === "stopping";

export const canStartEmulator = (status: HostAndroidStatus, avd: string | null): boolean =>
  status.available && avd !== null && (status.emulator.state === "stopped" || status.emulator.state === "failed");

export const canStopEmulator = (state: EmulatorState): boolean => state === "starting" || state === "running";

/** A live emulator, including one stuck shutting down, can be killed at once. */
export const canKillEmulator = (state: EmulatorState): boolean => canStopEmulator(state) || state === "stopping";

/** A link the host daemon made itself to the direct-access controller on the same computer, used while no sandbox is linked. */
export const isLocalLink = (link: { local?: boolean } | null | undefined): boolean => link?.local === true;

/** A sandbox link, or a local link that found the controller (`sandboxUrl` stays null while none runs). */
const isLinkActive = (link: AndroidLinkInfo): boolean => link.configured || (isLocalLink(link) && link.sandboxUrl !== null);

const isLinkPending = (link: AndroidLinkInfo): boolean => isLinkActive(link) && !link.connected && link.lastError === null;

/** Poll fast while the emulator boots or shuts down or the link dials, and slowly while a link exists so retries and drops show up. */
export function androidPollInterval(status: HostAndroidStatus | undefined): number | false {
  if (!status) return false;
  if (isEmulatorTransitioning(status.emulator.state) || isLinkPending(status.link)) return ANDROID_POLL_INTERVAL_MS;
  return isLinkActive(status.link) ? ANDROID_LINK_POLL_INTERVAL_MS : false;
}

export function pickAvd(status: HostAndroidStatus | undefined, selected: string | null): string | null {
  if (!status) return null;
  if (selected && status.avds.includes(selected)) return selected;
  if (status.emulator.avd && status.avds.includes(status.emulator.avd)) return status.emulator.avd;
  return status.avds[0] ?? null;
}

/** Devices adb can stream now (not offline or unauthorized). */
export const streamableDevices = (status: HostAndroidStatus | undefined): AndroidDevice[] =>
  status?.devices.filter((device) => device.state === "device") ?? [];

/** The picked device, else the host's default stream device, else the host emulator, else the first one. */
export function pickDevice(status: HostAndroidStatus | undefined, selected: string | null): AndroidDevice | null {
  const devices = streamableDevices(status);
  return (
    devices.find((device) => device.serial === selected) ??
    devices.find((device) => device.serial === status?.stream.device) ??
    devices.find((device) => device.hostEmulator) ??
    devices[0] ??
    null
  );
}

export const deviceLabel = (device: AndroidDevice): string => device.model ?? device.serial;

/** What a screen streams: the picked non-emulator device, else the host emulator's AVD. */
export function androidScreenName(status: HostAndroidStatus | undefined, serial: string | undefined): string | undefined {
  const device = status?.devices.find((item) => item.serial === serial);
  return device && !device.hostEmulator ? deviceLabel(device) : (status?.emulator.avd ?? undefined);
}

export const deviceMeta = (device: AndroidDevice): string => [ANDROID_COPY.deviceKinds[device.kind], device.serial].join(" · ");

const trimSlash = (url: string): string => url.trim().replace(/\/+$/, "").toLowerCase();

export const isLinkedTo = (link: AndroidLinkInfo, sandboxUrl: string | null): boolean =>
  link.configured && link.sandboxUrl !== null && sandboxUrl !== null && trimSlash(link.sandboxUrl) === trimSlash(sandboxUrl);

export function linkBadge(link: AndroidLinkInfo): { label: string; tone: Tone } {
  if (!isLinkActive(link)) return { label: ANDROID_COPY.linkStates.none, tone: "neutral" };
  if (link.connected) return { label: ANDROID_COPY.linkStates.connected, tone: "success" };
  return link.lastError
    ? { label: ANDROID_COPY.linkStates.failed, tone: "danger" }
    : { label: ANDROID_COPY.linkStates.connecting, tone: "warning" };
}

/** The automatic link: waiting while no direct-access controller runs on the computer, else like any link. */
export const localLinkBadge = (link: AndroidLinkInfo): { label: string; tone: Tone } =>
  link.sandboxUrl === null && !link.connected ? { label: ANDROID_COPY.linkStates.waiting, tone: "neutral" } : linkBadge({ ...link, configured: true });

export function emulatorMeta(emulator: EmulatorInfo): string | undefined {
  const parts = [
    emulator.serial,
    emulator.width && emulator.height ? `${emulator.width}×${emulator.height}` : null,
    emulator.serial && !emulator.managed ? ANDROID_COPY.adopted : null,
    emulator.serial ? (emulator.isolated ? ANDROID_COPY.isolation.isolated : ANDROID_COPY.isolation.notIsolated) : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

/** A live emulator outside a network namespace: the sandbox may not use it. */
export const isEmulatorUnisolated = (emulator: EmulatorInfo): boolean =>
  (emulator.state === "starting" || emulator.state === "running") && !emulator.isolated;

/** Why the sandbox link is disabled, or null. A host that never isolates (macOS) links whatever emulator runs; direct access needs no isolation. */
export const linkBlockedReason = (status: HostAndroidStatus | undefined, direct = false): string | null =>
  status && !direct && status.isolation !== "none" && isEmulatorUnisolated(status.emulator) ? ANDROID_COPY.linkBlocked : null;

export type IsolationNotice = { title: string; message: string };

/** Warns that isolation is off on the host, or that the running emulator was started outside it. Only a sandbox cares. */
export function isolationNotice(status: HostAndroidStatus, direct = false): IsolationNotice | null {
  if (direct) return null;
  if (status.isolation === "none") return { title: ANDROID_COPY.isolationOffTitle, message: ANDROID_COPY.isolationOff };
  if (isEmulatorUnisolated(status.emulator)) return { title: ANDROID_COPY.notIsolatedTitle, message: ANDROID_COPY.notIsolated };
  return null;
}

/** Longest side of the streamed screen in device pixels, capped to keep the stream light. */
export function androidScreenMaxSize(width: number, height: number, scale: number): number {
  return Math.max(1, Math.min(LIMITS.maxAndroidScreenSize, ANDROID_SCREEN_MAX_SIZE, Math.round(Math.max(width, height) * scale)));
}
