import { useEffect } from "react";
import { useScrollFade } from "../ScrollRow";

export function useSegmentScroll(enabled: boolean, value: string | null) {
  const scroll = useScrollFade(enabled);
  const { ref, measure } = scroll;

  useEffect(() => {
    const track = ref.current;
    if (!enabled || !track) return;
    measure();
    const segment = track.querySelector<HTMLElement>("[data-checked]");
    if (!segment) return;
    const left = segment.offsetLeft - (track.clientWidth - segment.offsetWidth) / 2;
    track.scrollTo?.({ left, behavior: "smooth" });
  }, [enabled, value, ref, measure]);

  return scroll;
}
