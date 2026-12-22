import { NativeModule, requireOptionalNativeModule, type EventSubscription } from "expo-modules-core";
import {
  TailnetFileTargetListSchema,
  TailnetStatusSchema,
  TailnetWaitingFileListSchema,
  type TailnetFileTarget,
  type TailnetStatus,
  type TailnetWaitingFile,
} from "@tesseract/protocol";

import type { TailnetEvents, TailnetStartOptions } from "./src/types";

export * from "./src/types";

declare class TesseractTailnetNative extends NativeModule<TailnetEvents> {
  isLinked(): boolean;
  start(options: TailnetStartOptions): Promise<void>;
  stop(): Promise<void>;
  login?(): Promise<void>;
  logout(): Promise<void>;
  status(): Promise<string>;
  forward(host: string, port: number): Promise<number>;
  closeForward(host: string, port: number): Promise<void>;
  survivedBackground?(): boolean;
  claim?(host: string, port: number): Promise<string>;
  fileTargets?(): Promise<string>;
  sendFile?(peerId: string, uri: string, name: string): Promise<void>;
  waitingFiles?(): Promise<string>;
  receiveFile?(name: string): Promise<string>;
  deleteWaitingFile?(name: string): Promise<void>;
}

const native = requireOptionalNativeModule<TesseractTailnetNative>("TesseractTailnet");
const linked = native?.isLinked() === true ? native : null;

const UNAVAILABLE_MESSAGE = "The Tesseract Network is not available in this build";
const OUTDATED_MESSAGE = "This build of Tesseract is too old for this feature. Update the app.";

const unavailable = (): never => {
  throw new Error(UNAVAILABLE_MESSAGE);
};

type OptionalMethod = "login" | "claim" | "fileTargets" | "sendFile" | "waitingFiles" | "receiveFile" | "deleteWaitingFile";

/** Native methods added after the first release: an over-the-air JS update can run on a binary without them. */
function method<K extends OptionalMethod>(name: K): NonNullable<TesseractTailnetNative[K]> {
  if (!linked) return unavailable();
  const fn = linked[name];
  if (typeof fn !== "function") throw new Error(OUTDATED_MESSAGE);
  return fn.bind(linked) as NonNullable<TesseractTailnetNative[K]>;
}

function parseJson<T>(json: string, schema: { safeParse: (value: unknown) => { success: boolean; data?: T } }): T | null {
  if (!json) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(json));
    return parsed.success ? (parsed.data as T) : null;
  } catch {
    return null;
  }
}

export const parseTailnetStatus = (json: string): TailnetStatus | null => parseJson<TailnetStatus>(json, TailnetStatusSchema);

export const parseFileTargets = (json: string): TailnetFileTarget[] => parseJson<TailnetFileTarget[]>(json, TailnetFileTargetListSchema) ?? [];

export const parseWaitingFiles = (json: string): TailnetWaitingFile[] => parseJson<TailnetWaitingFile[]>(json, TailnetWaitingFileListSchema) ?? [];

export const isTailnetAvailable = (): boolean => linked !== null;

/** Whether the app was never suspended during its last time in the background; false on builds that cannot tell. */
export const survivedBackground = (): boolean => linked?.survivedBackground?.() === true;

export const start = (options: TailnetStartOptions): Promise<void> => (linked ? linked.start(options) : unavailable());

export const stop = (): Promise<void> => (linked ? linked.stop() : Promise.resolve());

/** Starts (or restarts) the interactive login; the new `authUrl` shows up in the status. */
export const login = async (): Promise<void> => method("login")();

export const logout = (): Promise<void> => (linked ? linked.logout() : Promise.resolve());

export const status = async (): Promise<TailnetStatus | null> => (linked ? parseTailnetStatus(await linked.status()) : null);

export const forward = (host: string, port: number): Promise<number> => (linked ? linked.forward(host, port) : unavailable());

export const closeForward = (host: string, port: number): Promise<void> =>
  linked ? linked.closeForward(host, port) : Promise.resolve();

/** The controller's answer to a tailnet claim: HTTP status and raw body. */
export type TailnetClaimReply = { status: number; body: string };

export function parseClaimReply(json: string): TailnetClaimReply | null {
  try {
    const value: unknown = JSON.parse(json);
    if (typeof value !== "object" || value === null) return null;
    const { status, body } = value as Record<string, unknown>;
    return typeof status === "number" && typeof body === "string" ? { status, body } : null;
  } catch {
    return null;
  }
}

/**
 * `POST /v1/auth/claim` with the phone's tailnet identity, dialed by the node itself (ADR 0017). Local forwards
 * refuse the claim route: any app on the phone can open their loopback port.
 */
export const claim = async (host: string, port: number): Promise<TailnetClaimReply> => {
  const reply = parseClaimReply(await method("claim")(host, port));
  if (!reply) throw new Error("The tailnet claim returned an unreadable answer");
  return reply;
};

/** Taildrop: peers that accept files. */
export const fileTargets = async (): Promise<TailnetFileTarget[]> => parseFileTargets(await method("fileTargets")());

/** Taildrop: sends a `file://` or `content://` URI (or a plain path) to `peerId`; resolves once the transfer ends. */
export const sendFile = async (peerId: string, uri: string, name: string): Promise<void> => method("sendFile")(peerId, uri, name);

/** Taildrop: received files not yet picked up. */
export const waitingFiles = async (): Promise<TailnetWaitingFile[]> => parseWaitingFiles(await method("waitingFiles")());

/** Taildrop: moves a received file into the app's documents (`Taildrop/`) and returns its local path. */
export const receiveFile = async (name: string): Promise<string> => method("receiveFile")(name);

export const deleteWaitingFile = async (name: string): Promise<void> => method("deleteWaitingFile")(name);

const noop: EventSubscription = { remove: () => undefined };

export const addStatusListener = (listener: (status: TailnetStatus) => void): EventSubscription =>
  linked
    ? linked.addListener("status", ({ json }) => {
        const parsed = parseTailnetStatus(json);
        if (parsed) listener(parsed);
      })
    : noop;
