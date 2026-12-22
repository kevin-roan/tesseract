import { useCallback, useEffect, useState, type RefObject } from "react";
import { focusMainPane } from "../pane-dom";
import { useTerminalsScope } from "../scope";

type FocusRequest = { pane: "main" } | { pane: "terminal"; id: string | null };

/**
 * Moves the keyboard once the target is on screen, whoever has it now: a terminal may still have to be
 * attached or its panel opened. `shownId` is the active terminal while its view is rendered.
 */
export function usePaneFocus(shownId: string | null, mainRef?: RefObject<HTMLElement | null>) {
  const { sessions } = useTerminalsScope();
  const [request, setRequest] = useState<FocusRequest | null>(null);
  useEffect(() => {
    if (!request) return;
    if (request.pane === "main") focusMainPane(mainRef?.current ?? null);
    else if (shownId && (request.id === null || request.id === shownId)) sessions.get(shownId)?.host.focus();
    else return;
    setRequest(null);
  }, [request, shownId, sessions, mainRef]);
  /** Without an id: whichever terminal is active. */
  const focusTerminal = useCallback((id: string | null = null) => setRequest({ pane: "terminal", id }), []);
  const focusMain = useCallback(() => setRequest({ pane: "main" }), []);
  return { focusTerminal, focusMain };
}
