import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import type { PageNavigationState } from "../../../app/navigation";
import type { OpenShellParams } from "../types";

/** Runs a shell command another page navigated here for, once the terminals are reachable. */
export function useOpenShellParam(ready: boolean, actions: Record<OpenShellParams["openShell"], () => void>): void {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const { params, ...origin } = (state as PageNavigationState<Partial<OpenShellParams>> | null) ?? { at: 0 };
  const request = params?.openShell;
  const latest = useRef({ actions, origin, pathname, search });
  useEffect(() => {
    latest.current = { actions, origin, pathname, search };
  });
  useEffect(() => {
    if (!ready || !request) return;
    const current = latest.current;
    navigate({ pathname: current.pathname, search: current.search }, { replace: true, state: current.origin });
    current.actions[request]();
  }, [ready, request, navigate]);
}
