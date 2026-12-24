import { useCallback, useRef, useState } from "react";
import { PAGE_SIZE, PAGE_PRELOAD_MARGIN } from "./constants";

/** Mounts a long list a page at a time, adding the next one as its end scrolls into view. */
export function usePagedItems<T>(items: readonly T[]) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const observer = useRef<IntersectionObserver | null>(null);
  const showMore = useCallback(() => setLimit((current) => current + PAGE_SIZE), []);
  const endRef = useCallback(
    (node: Element | null) => {
      observer.current?.disconnect();
      observer.current = null;
      if (!node || typeof IntersectionObserver === "undefined") return;
      observer.current = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) showMore();
        },
        { rootMargin: PAGE_PRELOAD_MARGIN },
      );
      observer.current.observe(node);
    },
    [showMore],
  );
  const shown = items.length > limit ? items.slice(0, limit) : items;
  // A new key per page re-observes an end that is still in view after the page was added.
  return { shown, hidden: items.length - shown.length, pageKey: limit, endRef, showMore };
}
