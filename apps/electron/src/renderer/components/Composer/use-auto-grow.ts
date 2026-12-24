import { type RefObject, useLayoutEffect } from "react";
import { clampHeight } from "./model";

export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string, minHeight: number, maxHeight: number): void {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const fit = () => {
      element.style.height = "auto";
      const content = element.scrollHeight;
      element.style.height = `${clampHeight(content, minHeight, maxHeight)}px`;
      element.style.overflowY = content > maxHeight ? "auto" : "hidden";
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      fit();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, value, minHeight, maxHeight]);
}
