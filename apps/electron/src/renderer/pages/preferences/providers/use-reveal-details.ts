import { useCallback, useEffect, useRef, useState } from "react";

/** After another provider is picked, brings the top of its details into view: they may be below the list, or scrolled. */
export function useRevealDetails() {
  const listRef = useRef<HTMLElement>(null);
  const detailsRef = useRef<HTMLElement>(null);
  const [request, setRequest] = useState(0);
  const reveal = useCallback(() => setRequest((count) => count + 1), []);

  useEffect(() => {
    if (request === 0 || !listRef.current || !detailsRef.current) return;
    const list = listRef.current.getBoundingClientRect();
    const details = detailsRef.current.getBoundingClientRect();
    if (details.top < list.top || details.top >= list.bottom) detailsRef.current.scrollIntoView?.({ block: "start" });
  }, [request]);

  return { listRef, detailsRef, reveal };
}
