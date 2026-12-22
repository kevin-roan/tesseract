import type { TerminalInfo, TerminalKind } from "@tesseract/protocol";
import type { WidthBounds } from "../../components/ResizeHandle";
import { MIN_PANE_SHARE, PANEL_SIZE } from "./constants";
import { kindLabel } from "./model";

export type PanelPlacement = "bottom" | "left" | "right";

export const PANEL_PLACEMENTS: readonly PanelPlacement[] = ["left", "bottom", "right"];

export interface PanelTab {
  id: string;
  kind: TerminalKind;
  label: string;
}

const toTab = ({ id, kind }: TerminalInfo): PanelTab => ({ id, kind, label: kindLabel(kind) });

/** Every session of a terminals page, in its order. */
export const listTabs = (sessions: readonly TerminalInfo[] | null): PanelTab[] => (sessions ?? []).map(toTab);

export function panelTabs(sessions: readonly TerminalInfo[] | null, projectId: string): PanelTab[] {
  const running = (sessions ?? [])
    .filter((info) => info.projectId === projectId && info.state === "running")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const seen = new Map<string, number>();
  return running.map((info) => {
    const position = (seen.get(info.kind) ?? 0) + 1;
    seen.set(info.kind, position);
    const label = position === 1 ? kindLabel(info.kind) : `${kindLabel(info.kind)} ${position}`;
    return { id: info.id, kind: info.kind, label };
  });
}

export function panelBounds(placement: PanelPlacement, available: number | null): WidthBounds {
  const { default: fallback, min, minContent } = PANEL_SIZE[placement];
  const room = available === null ? Math.max(fallback, min) : available - minContent;
  return { min, max: Math.max(min, room) };
}

export const clampPanelSize = (size: number, bounds: WidthBounds): number => Math.min(Math.max(size, bounds.min), bounds.max);

export type PanelSplit = "row" | "column";

export interface StoredGroup {
  split: PanelSplit;
  ids: string[];
  /** Relative pane sizes by terminal id; missing ones are equal. */
  shares?: Record<string, number>;
}

export interface PanelGroup {
  id: string;
  split: PanelSplit;
  tabs: PanelTab[];
  /** The part of the split each tab takes, in the order of `tabs`. */
  shares: number[];
}

export interface PaneBox {
  left: string;
  top: string;
  width: string;
  height: string;
}

function normalizedShares(ids: readonly string[], stored: Record<string, number> = {}): number[] {
  const weights = ids.map((id) => {
    const weight = stored[id];
    return typeof weight === "number" && weight > 0 ? weight : null;
  });
  const known = weights.filter((weight) => weight !== null);
  const fallback = known.length > 0 ? known.reduce((sum, weight) => sum + weight, 0) / known.length : 1;
  const filled = weights.map((weight) => weight ?? fallback);
  const total = filled.reduce((sum, weight) => sum + weight, 0);
  return filled.map((weight) => weight / total);
}

const isUneven = (shares: readonly number[]) => shares.some((share) => Math.abs(share - 1 / shares.length) > 0.001);

function storedGroup({ split, tabs, shares }: Pick<PanelGroup, "split" | "tabs" | "shares">): StoredGroup {
  return {
    split,
    ids: tabs.map((tab) => tab.id),
    ...(isUneven(shares) ? { shares: Object.fromEntries(tabs.map((tab, index) => [tab.id, shares[index] ?? 0])) } : {}),
  };
}

const storedGroups = (groups: readonly PanelGroup[]): StoredGroup[] => groups.filter((group) => group.tabs.length > 1).map(storedGroup);

export function panelGroups(tabs: readonly PanelTab[], stored: readonly StoredGroup[]): PanelGroup[] {
  const byId = new Map(tabs.map((tab) => [tab.id, tab]));
  const placed = new Set<string>();
  const groups: PanelGroup[] = [];
  for (const group of stored) {
    const members = group.ids.flatMap((id) => {
      const tab = byId.get(id);
      if (!tab || placed.has(id)) return [];
      placed.add(id);
      return [tab];
    });
    const first = members[0];
    if (first) groups.push({ id: first.id, split: group.split, tabs: members, shares: normalizedShares(members.map((tab) => tab.id), group.shares) });
  }
  for (const tab of tabs) if (!placed.has(tab.id)) groups.push({ id: tab.id, split: "row", tabs: [tab], shares: [1] });
  const order = new Map(tabs.map((tab, index) => [tab.id, index]));
  const rank = (group: PanelGroup) => Math.min(...group.tabs.map((tab) => order.get(tab.id) ?? 0));
  return groups.sort((a, b) => rank(a) - rank(b));
}

/** Puts a new terminal after its anchor; the split it joins goes back to equal panes. */
export function joinGroup(groups: readonly PanelGroup[], anchorId: string, newId: string, split: PanelSplit): StoredGroup[] {
  return groups
    .map((group) => {
      const { ids, ...rest } = storedGroup(group);
      const kept = ids.filter((id) => id !== newId);
      const at = kept.indexOf(anchorId);
      if (at === -1) return { ...rest, ids: kept };
      return { split, ids: [...kept.slice(0, at + 1), newId, ...kept.slice(at + 1)] };
    })
    .filter((group) => group.ids.length > 1);
}

/** Moves the divider next to a pane (the one after it, or before the last pane) by a share of the split. */
export function resizeGroup(groups: readonly PanelGroup[], paneId: string, delta: number): StoredGroup[] {
  return storedGroups(
    groups.map((group) => {
      const index = group.tabs.findIndex((tab) => tab.id === paneId);
      if (index === -1 || group.tabs.length < 2) return group;
      const before = Math.min(index, group.tabs.length - 2);
      const room = { before: group.shares[before] ?? 0, after: group.shares[before + 1] ?? 0 };
      const moved = Math.min(Math.max(delta, Math.min(0, MIN_PANE_SHARE - room.before)), Math.max(0, room.after - MIN_PANE_SHARE));
      const shares = [...group.shares];
      shares[before] = room.before + moved;
      shares[before + 1] = room.after - moved;
      return { ...group, shares };
    }),
  );
}

/** The pane that takes over when `id` closes: the one before it in its split, else the one after. */
export function closingNeighbor(group: PanelGroup | null, id: string): string | null {
  const ids = group?.tabs.map((tab) => tab.id) ?? [];
  const at = ids.indexOf(id);
  return at === -1 ? null : (ids[at - 1] ?? ids[at + 1] ?? null);
}

export function groupOf(groups: readonly PanelGroup[], id: string | null): PanelGroup | null {
  if (id === null) return null;
  return groups.find((group) => group.tabs.some((tab) => tab.id === id)) ?? null;
}

export function paneBox(index: number, shares: readonly number[], split: PanelSplit): PaneBox {
  const offset = `${shares.slice(0, index).reduce((sum, share) => sum + share, 0) * 100}%`;
  const size = `${(shares[index] ?? 1) * 100}%`;
  return split === "row" ? { left: offset, top: "0%", width: size, height: "100%" } : { left: "0%", top: offset, width: "100%", height: size };
}
