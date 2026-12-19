import { useCallback, useMemo } from "react";
import { pageKeyOf } from "./feedback";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { ROUTE, SEARCH_PARAM, type PageId, type PreferencesSectionId } from "../../shared/routes";

export interface PageNavigationState<T = Record<string, unknown>> {
  params?: T;
  at: number;
  /** Where the user came from, kept while moving within the target page. */
  from?: string;
}

export function useNavigateTo() {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(
    (page: PageId, params?: Record<string, unknown>, sub = "") => {
      const target = ROUTE.page(page, sub);
      const here = location.pathname;
      const samePage = pageKeyOf(here) === page;
      const previous = (location.state as PageNavigationState | null)?.from;
      const from = samePage ? previous : `${here}${location.search}`;
      const state: PageNavigationState = { params, at: Date.now(), ...(from ? { from } : {}) };
      navigate(target, { state });
    },
    [navigate, location],
  );
}

/** Returns to the screen that opened this page, or null when it was not opened from another page. */
export function useBackToOrigin(): (() => void) | null {
  const navigate = useNavigate();
  const from = (useLocation().state as PageNavigationState | null)?.from;
  return useMemo(() => (from ? () => navigate(from) : null), [from, navigate]);
}

export function usePageParams<T = Record<string, unknown>>(): { params: T | null; at: number | null } {
  const state = useLocation().state as PageNavigationState<T> | null;
  return { params: state?.params ?? null, at: state?.at ?? null };
}

export function usePreferencesRoute() {
  const [search, setSearch] = useSearchParams();
  const section = search.get(SEARCH_PARAM.preferences);
  const open = useCallback(
    (id?: PreferencesSectionId) =>
      setSearch((current) => {
        const next = new URLSearchParams(current);
        next.set(SEARCH_PARAM.preferences, id ?? "");
        return next;
      }),
    [setSearch],
  );
  const close = useCallback(
    () =>
      setSearch((current) => {
        const next = new URLSearchParams(current);
        next.delete(SEARCH_PARAM.preferences);
        return next;
      }),
    [setSearch],
  );
  return { open: section !== null, section: section || null, openPreferences: open, closePreferences: close };
}
