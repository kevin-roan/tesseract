import { useLayoutEffect, useRef, type RefObject } from "react";
import { ipc } from "../../../lib/ipc";

export function useApprovalFit<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const fit = () => void ipc.remoteDesktop.approvalResized(element.getBoundingClientRect().height);
    fit();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return ref;
}
