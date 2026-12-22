import { DESKTOP_CODECS, type DesktopCodec } from "@tesseract/protocol";
import type { CaptureSize, RemoteDesktopAnswer, RemoteDesktopPermission } from "../../shared/contracts/remoteDesktop";
import { IpcError } from "../../shared/ipc-types";
import { REMOTE_DESKTOP_MAIN_LABELS as LABELS } from "../labels";
import { remoteDesktop, startRemoteDesktop } from "../services/remote-desktop";
import { fitApprovalWindow, ownsApproval } from "../windows/remote-desktop-windows";
import { defineService, type HandlerContext } from "./_framework/define";

const ANSWERS: readonly RemoteDesktopAnswer[] = ["view", "control", "deny"];
const PERMISSIONS: readonly RemoteDesktopPermission[] = ["screen", "accessibility"];

function check(valid: boolean): void {
  if (!valid) throw new IpcError("invalid_argument", LABELS.invalidRequest);
}

function captureWindow(context: HandlerContext, streamId?: unknown) {
  const service = remoteDesktop();
  if (!service.ownsCapture(context.sender)) throw new IpcError("forbidden", LABELS.captureOnly);
  if (streamId !== undefined) check(Number.isInteger(streamId));
  return service;
}

function isSize(size: CaptureSize): boolean {
  const values = [size?.width, size?.height, size?.sourceWidth, size?.sourceHeight];
  return values.every((value) => Number.isInteger(value) && value > 0);
}

export default defineService(
  "remoteDesktop",
  {
    state: () => remoteDesktop().state(),
    answer: (_context, approvalId, answer) => {
      check(typeof approvalId === "string" && ANSWERS.includes(answer));
      remoteDesktop().answer(approvalId, answer);
    },
    approvalResized: (context, height) => {
      if (!ownsApproval(context.sender)) throw new IpcError("forbidden", LABELS.approvalOnly);
      check(Number.isFinite(height) && height > 0);
      fitApprovalWindow(height);
    },
    revokeControl: (_context, viewerId) => {
      check(typeof viewerId === "string");
      remoteDesktop().revokeControl(viewerId);
    },
    stopSharing: () => remoteDesktop().stopSharing(),
    openPermission: async (_context, permission) => {
      check(PERMISSIONS.includes(permission));
      await remoteDesktop().openPermission(permission);
    },
    captureReady: (context, codecs) => {
      check(Array.isArray(codecs));
      captureWindow(context).captureReady(codecs.filter((codec): codec is DesktopCodec => DESKTOP_CODECS.includes(codec)));
    },
    captureStarted: (context, streamId, size) => {
      const service = captureWindow(context, streamId);
      check(isSize(size));
      service.captureStarted(streamId, size);
    },
    captureEnded: (context, streamId, reason, message) => {
      const service = captureWindow(context, streamId);
      service.captureEnded(streamId, reason === "error" ? "error" : "source-gone", typeof message === "string" ? message : null);
    },
    captureFrame: (context, streamId, keyFrame, data) => {
      const service = captureWindow(context, streamId);
      check(data instanceof Uint8Array);
      return service.captureFrame(streamId, keyFrame === true, data);
    },
  },
  { start: () => startRemoteDesktop() },
);
