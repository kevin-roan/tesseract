import * as Device from "expo-device";
import type { QueryClient } from "@tanstack/react-query";
import type { AccountSession } from "@tesseract/protocol";

import { forgetClaimedMachines } from "@/features/account-devices/services/claim";
import { connectTailnet, disconnectTailnet } from "@/features/tailnet";

import { accountApi, type AccountApi } from "../api/client";
import { useAccountStore } from "../store/account-store";
import { MOBILE_DEVICE_KIND } from "../utils/content";
import { deviceHostname } from "../utils/hostname";

export async function connectDevice(token: string, api: AccountApi = accountApi()): Promise<void> {
  const key = await api.createDeviceKey(token, { kind: MOBILE_DEVICE_KIND, hostname: deviceHostname(Device.deviceName) });
  await connectTailnet(key);
}

export type StartResult = { session: AccountSession; connectError: unknown };

/** Keeps the session even when joining the network fails, so the account screen can offer a reconnect. */
export async function startSession(session: AccountSession, api: AccountApi = accountApi(), queryClient?: QueryClient): Promise<StartResult> {
  await forgetClaimedMachines(session.account.id, queryClient).catch(() => undefined);
  await useAccountStore.getState().setSession(session);
  try {
    await connectDevice(session.token, api);
    return { session, connectError: null };
  } catch (error) {
    return { session, connectError: error };
  }
}

export async function endSession(): Promise<void> {
  await disconnectTailnet({ logout: true }).catch(() => undefined);
  await useAccountStore.getState().clear();
}

/** Signing out also forgets the computers this phone claimed through the account, with their device tokens. */
export async function signOut(api: AccountApi = accountApi(), queryClient?: QueryClient): Promise<void> {
  const token = useAccountStore.getState().session?.token;
  // First, while the computers are still reachable: they are told to stop pushing to this phone.
  await forgetClaimedMachines(undefined, queryClient).catch(() => undefined);
  if (token) await api.signOut(token).catch(() => undefined);
  await endSession();
}

export async function deleteAccount(api: AccountApi = accountApi(), queryClient?: QueryClient): Promise<void> {
  const token = useAccountStore.getState().session?.token;
  if (token) await api.deleteAccount(token);
  await forgetClaimedMachines(undefined, queryClient).catch(() => undefined);
  await endSession();
}
