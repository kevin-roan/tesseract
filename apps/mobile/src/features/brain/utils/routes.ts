import type { Href } from "expo-router";

export const BRAIN_ROUTE = "/brain";
export const NEW_BRAIN_ROUTE = "/brain/new";
/** Route param of a new chat that starts with a context picked. */
export const BRAIN_PARAM = "brain";

const SCHEME = "tesseract:/";

type Scope = { on?: string };

export const brainRoute = (scope: Scope = {}): Href => ({ pathname: BRAIN_ROUTE, params: scope }) as unknown as Href;

export const newBrainContextRoute = (scope: Scope = {}): Href => ({ pathname: NEW_BRAIN_ROUTE, params: scope }) as unknown as Href;

export const brainContextRoute = (id: string, scope: Scope = {}): Href => ({ pathname: "/brain/[id]", params: { id, ...scope } }) as unknown as Href;

export const brainChatRoute = (context: { id: string; projectId: string | null }, scope: Scope = {}): Href =>
  ({
    pathname: "/sandbox/agent/[id]",
    params: { id: "new", ...(context.projectId ? { projectId: context.projectId } : {}), [BRAIN_PARAM]: context.id, ...scope },
  }) as unknown as Href;

/** For the window over other apps, which has no screens of its own. */
export const brainLink = (id?: string): string => `${SCHEME}${BRAIN_ROUTE}${id ? `/${encodeURIComponent(id)}` : ""}`;
