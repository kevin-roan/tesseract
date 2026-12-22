import { defineIpcFixtures } from "../types";
import { hostAndroid, hostState } from "./data";

export default defineIpcFixtures({
  hostShell: {
    state: () => hostState,
    refresh: () => hostState,
    localState: () => hostState,
    androidStatus: () => hostAndroid,
    stopEmulator: () => {
      hostAndroid.emulator = { ...hostAndroid.emulator, state: "stopped", serial: null };
      return hostAndroid;
    },
    startEmulator: (avd) => {
      hostAndroid.emulator = { ...hostAndroid.emulator, state: "running", avd, serial: "127.0.0.1:41555", isolated: true, startedAt: new Date().toISOString() };
      return hostAndroid;
    },
    linkSandbox: (sandboxUrl) => {
      hostAndroid.link = { configured: true, sandboxUrl, connected: true, lastError: null, local: false };
      return hostAndroid.link;
    },
    openEmulatorViewer: () => undefined,
  },
});
