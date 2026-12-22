import { defineIpcFixtures } from "../types";
import { REMOTE_DESKTOP_STATE } from "./data";

export default defineIpcFixtures({
  remoteDesktop: {
    state: () => REMOTE_DESKTOP_STATE,
    answer: () => undefined,
    approvalResized: () => undefined,
    revokeControl: () => undefined,
    stopSharing: () => undefined,
    openPermission: () => undefined,
  },
});
