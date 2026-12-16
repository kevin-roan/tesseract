import { useCallback, useMemo } from "react";
import { router, type Href } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { confirm } from "@/lib/confirm";
import { useYourComputers } from "@/features/account-devices";
import { describeError } from "@/features/sandbox/utils/errors";
import { useTailnetStatus } from "@/features/tailnet";

import { signOutOfTailscale } from "../services/session";
import { NETWORK_CONFIRM, RECEIVED_FILES_ROUTE } from "../utils/content";
import { networkRows } from "../utils/view";
import { useTailscaleSignIn } from "./use-tailscale-sign-in";

export function useNetworkScreen() {
  const signIn = useTailscaleSignIn();
  const status = useTailnetStatus();
  const computers = useYourComputers();
  const queryClient = useQueryClient();
  const signOut = useMutation({ mutationFn: () => signOutOfTailscale(queryClient) });
  const { mutate: signOutNow } = signOut;

  const confirmSignOut = useCallback(async () => {
    if (await confirm(NETWORK_CONFIRM.signOut)) signOutNow();
  }, [signOutNow]);

  return {
    signIn,
    computers,
    rows: useMemo(() => networkRows(status), [status]),
    showStatus: signIn.phase !== "signed_out" && signIn.phase !== "unavailable",
    canSignOut: signIn.phase !== "signed_out" && signIn.phase !== "unavailable",
    signOut: confirmSignOut,
    signingOut: signOut.isPending,
    error: signOut.error ? describeError(signOut.error) : null,
    openReceivedFiles: () => router.push(RECEIVED_FILES_ROUTE as Href),
    back: () => (router.canGoBack() ? router.back() : router.replace("/")),
  };
}
