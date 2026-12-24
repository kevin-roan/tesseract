import { useEffect, useRef } from "react";
import { useAccelGuardWhileFocused } from "../../../components/AccelGuard";
import { useTerminalsScope } from "../scope";

const composerHasFocus = () => Boolean(document.activeElement?.closest("[data-composer]"));

export function useTerminalView(id: string, visible: boolean, focused = visible) {
  const ref = useRef<HTMLDivElement>(null);
  const { sessions } = useTerminalsScope();
  useAccelGuardWhileFocused(ref);

  useEffect(() => {
    const element = ref.current;
    const session = sessions.get(id);
    if (!element || !session) return undefined;
    session.host.mount(element);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => session.host.refit());
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      session.host.unmount(element);
    };
  }, [id, sessions]);

  useEffect(() => {
    if (!visible) return;
    const session = sessions.get(id);
    session?.host.refit();
    if (focused && !composerHasFocus()) session?.host.focus();
  }, [id, visible, focused, sessions]);

  return ref;
}
