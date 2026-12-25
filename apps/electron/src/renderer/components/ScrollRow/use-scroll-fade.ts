import { useCallback, useEffect, useRef, useState, type WheelEvent } from "react";

const EDGE_TOLERANCE = 1;

export function useScrollFade(enabled: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [fades, setFades] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const track = ref.current;
    if (!track) return;
    const start = track.scrollLeft > EDGE_TOLERANCE;
    const end = track.scrollLeft + track.clientWidth < track.scrollWidth - EDGE_TOLERANCE;
    setFades((current) => (current.start === start && current.end === end ? current : { start, end }));
  }, []);

  useEffect(() => {
    const track = ref.current;
    if (!enabled || !track || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    if (track.firstElementChild) observer.observe(track.firstElementChild);
    return () => observer.disconnect();
  }, [enabled, measure]);

  const onWheel = useCallback((event: WheelEvent<HTMLDivElement>) => {
    if (event.deltaX === 0) event.currentTarget.scrollLeft += event.deltaY;
  }, []);

  return {
    ref,
    measure,
    fadeStart: enabled && fades.start,
    fadeEnd: enabled && fades.end,
    onWheel: enabled ? onWheel : undefined,
    onScroll: enabled ? measure : undefined,
  };
}
