import * as Device from "expo-device";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import type { QueryClient } from "@tanstack/react-query";

import { deviceHostname } from "@/features/account/utils/hostname";
import { forgetTailnetClaims } from "@/features/account-devices";
import { disconnectTailnet, loginTailnet, startTailscale, waitForLoginStep, type LoginStep } from "@/features/tailnet";
import { useTailnetStore } from "@/features/tailnet/store/tailnet-store";

/** Starts the node on Tailscale's control plane and waits until it is either signed in or has a login URL. */
export async function signInWithTailscale(): Promise<LoginStep> {
  await startTailscale(deviceHostname(Device.deviceName));
  const status = useTailnetStore.getState().status;
  if (status?.state === "needs_login" && !status.authUrl) await loginTailnet();
  return waitForLoginStep();
}

/** Tailscale's login page in the in-app browser; it is closed again once the node is signed in (iOS). */
export async function openTailscaleLogin(url: string): Promise<void> {
  await WebBrowser.openBrowserAsync(url, { createTask: false });
}

export async function closeTailscaleLogin(): Promise<void> {
  if (Platform.OS === "ios") await WebBrowser.dismissBrowser().catch(() => undefined);
}

/** Logs the node out of Tailscale and forgets the computers (and their device tokens) claimed through it. */
export async function signOutOfTailscale(queryClient?: QueryClient): Promise<void> {
  await forgetTailnetClaims(undefined, queryClient).catch(() => undefined);
  await disconnectTailnet({ logout: true });
}
