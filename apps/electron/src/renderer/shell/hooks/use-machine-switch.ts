import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { SEARCH_PARAM } from "../../../shared/routes";
import { useConnectionState } from "../../app/connection";
import { MACHINE_SCOPED_QUERY_KEYS } from "../../features/machines";
import { resetMachineState } from "../machine-state";

function keptSearch(search: string): string {
  const preferences = new URLSearchParams(search).get(SEARCH_PARAM.preferences);
  return preferences === null ? "" : `?${new URLSearchParams({ [SEARCH_PARAM.preferences]: preferences })}`;
}

/**
 * Starts the window over when the active machine changes. Returns a revision to key machine-bound views by; it moves only
 * once the old route is gone, so remounted views never read the previous machine's run or project from it.
 */
export function useMachineSwitch(home: (pathname: string) => string): number {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const machine = useConnectionState((state) => state.config?.apiUrl ?? null);
  const [revision, setRevision] = useState(0);
  const previous = useRef(machine);
  const leaving = useRef<string | null>(null);
  const latest = useRef({ home, location, navigate });
  latest.current = { home, location, navigate };

  useEffect(() => {
    const from = previous.current;
    if (machine === null || machine === from) return;
    previous.current = machine;
    if (from === null) return;
    const { home: homeOf, location: here, navigate: go } = latest.current;
    leaving.current = here.key;
    void go({ pathname: homeOf(here.pathname), search: keptSearch(here.search) }, { replace: true, state: null });
  }, [machine]);

  useEffect(() => {
    if (leaving.current === null || leaving.current === location.key) return;
    leaving.current = null;
    resetMachineState();
    for (const queryKey of MACHINE_SCOPED_QUERY_KEYS) void queryClient.resetQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey: ["api"] });
    setRevision((value) => value + 1);
  }, [location.key, queryClient]);

  return revision;
}
