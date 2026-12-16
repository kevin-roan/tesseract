import { useCallback, useLayoutEffect } from "react";
import { useSettings, useUpdateSettings } from "./settings";

/** Root attribute that turns on the redaction styles in `theme/base.css`. */
export const INCOGNITO_ATTRIBUTE = "data-incognito";

/**
 * Incognito hides project names, paths and account emails on screen so people around can't see what you work on.
 * Only what is drawn changes: data, requests, ids and chats are untouched, and the text is still in the page.
 */
export function useIncognito(): { on: boolean; toggle(): void } {
  const on = useSettings().incognito;
  const { mutate } = useUpdateSettings();
  const toggle = useCallback(() => mutate({ incognito: !on }), [mutate, on]);
  return { on, toggle };
}

export function setIncognitoRoot(on: boolean, root: HTMLElement | undefined = globalThis.document?.documentElement): void {
  if (!root) return;
  if (on) root.setAttribute(INCOGNITO_ATTRIBUTE, "");
  else root.removeAttribute(INCOGNITO_ATTRIBUTE);
}

/** Mirrors the setting onto the document root; toggling never re-renders or remounts the app. */
export function useIncognitoRoot(): void {
  const { on } = useIncognito();
  useLayoutEffect(() => setIncognitoRoot(on), [on]);
}
