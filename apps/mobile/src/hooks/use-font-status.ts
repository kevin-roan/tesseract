import { useSyncExternalStore } from "react";

let loaded = true;
const listeners = new Set<() => void>();

export function setFontsLoaded(next: boolean): void {
  if (loaded === next) return;
  loaded = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const read = () => loaded;

/** True once the bundled faces are registered; the theme draws in the system font until then. */
export function useFontStatus(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}
