import { createContext, useCallback, useContext, useId, useLayoutEffect, useMemo, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

type BannerSpace = {
  /** How far the screen moves down: the tallest visible banner, less the status bar the screen already leaves free. */
  space: number;
  report: (id: string, height: number) => void;
  release: (id: string) => void;
};

export const BannerSpaceContext = createContext<BannerSpace | null>(null);

export function useBannerSpaceValue(): BannerSpace {
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const [heights, setHeights] = useState<Record<string, number>>({});

  const report = useCallback(
    (id: string, height: number) => setHeights((current) => (current[id] === height ? current : { ...current, [id]: height })),
    [],
  );
  const release = useCallback(
    (id: string) => setHeights((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id))),
    [],
  );

  const space = Math.max(0, Math.max(0, ...Object.values(heights)) - top);
  return useMemo(() => ({ space, report, release }), [space, report, release]);
}

export const useBannerSpace = (): number => useContext(BannerSpaceContext)?.space ?? 0;

/** Reports a banner's height while it is mounted. */
export function useBannerLayout() {
  const id = useId();
  const context = useContext(BannerSpaceContext);
  const report = context?.report;
  const release = context?.release;

  useLayoutEffect(() => () => release?.(id), [id, release]);

  return useCallback((event: LayoutChangeEvent) => report?.(id, event.nativeEvent.layout.height), [id, report]);
}
