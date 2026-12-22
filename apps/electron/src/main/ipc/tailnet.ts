import { HOST_TAILNET_MODES, type HostTailnetMode } from "../../shared/contracts/tailnet";
import { IpcError } from "../../shared/ipc-types";
import { mainContext } from "../context";
import { onAccountChanged, onAccountClaimChanged } from "../services/account";
import {
  hostTailnetAvatar,
  hostTailnetState,
  initHostTailnet,
  onHostClaimChanged,
  openReceivedFile,
  openTaildropFolder,
  receivedFiles,
  resetHostTailnet,
  restartHostTailnet,
  setHostTailnetMode,
  signInHostTailnet,
  signOutHostTailnet,
  stopHostTailnet,
  syncHostTailnet,
} from "../services/host-tailnet";
import { onSettingsChanged } from "../services/settings";
import { defineService } from "./_framework/define";

function requireMode(mode: unknown): HostTailnetMode {
  if (!HOST_TAILNET_MODES.includes(mode as HostTailnetMode)) throw new IpcError("invalid_argument", `Unknown mode ${String(mode)}`);
  return mode as HostTailnetMode;
}

export default defineService(
  "tailnet",
  {
    state: () => hostTailnetState(),
    setMode: (_context, mode) => setHostTailnetMode(requireMode(mode)),
    restart: () => restartHostTailnet(),
    signIn: () => signInHostTailnet(),
    signOut: () => signOutHostTailnet(),
    avatar: () => hostTailnetAvatar(),
    openTaildrop: () => openTaildropFolder(),
    received: () => receivedFiles(),
    openReceived: (_context, name) => openReceivedFile(name),
  },
  {
    start: () => {
      if (mainContext().fixtures) return;
      const stopAccount = onAccountChanged((next, previous) => {
        const sameAccount = next.account?.id === previous.account?.id && next.serverUrl === previous.serverUrl;
        if (sameAccount) return;
        // Signed out, deleted, or another account/server: the node's identity belongs to the old one. Signing in
        // moves the node from Tailscale to the account's network (ADR 0017: accounts are the optional mode).
        if (previous.account) void resetHostTailnet().then(() => syncHostTailnet());
        else void restartHostTailnet();
      });
      const stopSettings = onSettingsChanged((next, previous) => {
        if (next.hostTailnet !== previous.hostTailnet) void syncHostTailnet();
      });
      const stopClaim = onAccountClaimChanged(() => onHostClaimChanged());
      void initHostTailnet();
      return async () => {
        stopAccount();
        stopClaim();
        stopSettings();
        await stopHostTailnet();
      };
    },
  },
);
