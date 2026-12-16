import { useCallback, useEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";

import { describeError } from "@/features/sandbox/utils/errors";
import { isTailnetAvailable, isTailscaleConfig, loginTailnet, useTailnetConfig, useTailnetStatus } from "@/features/tailnet";

import { closeTailscaleLogin, openTailscaleLogin, signInWithTailscale } from "../services/session";
import { signInPhase, signInView } from "../utils/view";

/** "Continue with Tailscale": starts the node, opens Tailscale's login page, and closes it once the node is signed in. */
export function useTailscaleSignIn() {
  const status = useTailnetStatus();
  const { config, loaded } = useTailnetConfig();
  const configured = isTailscaleConfig(config);
  const phase = signInPhase(isTailnetAvailable(), configured, status);
  const browserOpen = useRef(false);
  const authUrl = status?.state === "needs_login" ? (status.authUrl ?? null) : null;

  const open = useCallback((url: string) => {
    browserOpen.current = true;
    openTailscaleLogin(url).catch(() => {
      browserOpen.current = false;
    });
  }, []);

  const start = useMutation({
    mutationFn: async () => {
      const step = await signInWithTailscale();
      if (step.state === "needs_login") open(step.authUrl);
    },
  });

  const relogin = useMutation({
    mutationFn: async () => {
      if (authUrl) {
        open(authUrl);
        return;
      }
      await loginTailnet();
    },
  });

  useEffect(() => {
    if (phase !== "running" || !browserOpen.current) return;
    browserOpen.current = false;
    void closeTailscaleLogin();
  }, [phase]);

  const failure = start.error ?? relogin.error;
  const { mutate: startNow } = start;
  const { mutate: reloginNow } = relogin;

  return {
    loaded,
    phase,
    view: signInView(phase, status),
    available: phase !== "unavailable",
    signedIn: phase === "running",
    pending: phase === "starting" || phase === "needs_login",
    login: status?.state === "running" ? (status.selfUser?.loginName ?? null) : null,
    authUrl,
    signIn: useCallback(() => (phase === "needs_login" ? reloginNow() : startNow()), [phase, reloginNow, startNow]),
    signingIn: start.isPending || relogin.isPending,
    error: failure ? describeError(failure) : null,
  };
}

export type TailscaleSignInState = ReturnType<typeof useTailscaleSignIn>;
