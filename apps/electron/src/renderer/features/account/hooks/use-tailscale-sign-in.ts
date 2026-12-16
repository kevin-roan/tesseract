import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { HostTailnetState } from "../../../../shared/contracts/tailnet";
import { errorMessage } from "../../../components/FormDialog";
import { ipc } from "../../../lib/ipc";
import { TAILNET_STATE_KEY } from "../constants";
import { TAILSCALE_SIGN_IN_LABELS as L } from "../labels";
import { tailscaleSignIn, type TailscaleAction, type TailscaleSignInView } from "../model";
import { useHostTailnetState } from "./use-host-tailnet";

export interface TailscaleSignIn {
  state: HostTailnetState | null;
  view: TailscaleSignInView | null;
  busy: boolean;
  /** Set after Sign in with Tailscale opened the browser, until the node runs. */
  waiting: boolean;
  error: string | null;
  run(action: TailscaleAction): void;
}

/** Sign in with Tailscale (ADR 0017) for this computer's node; shared by onboarding and Settings. */
export function useTailscaleSignIn(): TailscaleSignIn {
  const queryClient = useQueryClient();
  const state = useHostTailnetState();
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    (action: TailscaleAction) => {
      setBusy(true);
      setError(null);
      const task = action === "sign-in" ? ipc.tailnet.signIn() : ipc.tailnet.signOut();
      void task
        .then((next) => {
          queryClient.setQueryData(TAILNET_STATE_KEY, next);
          setOpened(action === "sign-in" && next.status !== "running");
        })
        .catch((failure: unknown) => setError((action === "sign-in" ? L.signInFailed : L.signOutFailed)(errorMessage(failure))))
        .finally(() => setBusy(false));
    },
    [queryClient],
  );

  const view = tailscaleSignIn(state);
  const waiting = opened && state?.status === "needs_login";
  return { state, view: waiting && view ? { ...view, subtitle: L.waiting } : view, busy, waiting, error, run };
}
