import type { RemoteDesktopApproval, RemoteDesktopState, RemoteDesktopViewer } from "../../../shared/contracts/remoteDesktop";

export const REMOTE_DESKTOP_STATE: RemoteDesktopState = {
  policy: "ask",
  connection: "connected",
  platform: "linux",
  displayServer: "x11",
  capabilities: { windows: true, input: true, inputReason: null, capture: true, captureReason: null, codecs: ["h264", "jpeg"] },
  viewers: [],
  approvals: [],
};

export const FIXTURE_VIEWER: RemoteDesktopViewer = { viewerId: "dv_1", deviceName: "Pixel 9", address: "100.64.0.7", sourceName: "Screen 1", control: true };

export const FIXTURE_APPROVAL: RemoteDesktopApproval = {
  id: "approval-1",
  kind: "view",
  deviceName: "Pixel 9",
  address: "100.64.0.7",
  sourceName: "Screen 1",
  sourceKind: "screen",
  control: true,
  expiresAt: 0,
};
