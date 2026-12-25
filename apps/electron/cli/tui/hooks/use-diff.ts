import type { TesseractClient } from "@tesseract/client";
import { DEFAULT_CLI_PREFS, LAYOUT } from "../constants";
import { buildSplitRows, buildUnifiedRows, parseUnifiedDiff } from "../diff-parse";
import { TUI_LABELS } from "../labels";
import { clampScroll } from "../primitives";
import type { DiffFile, DiffLayout, DiffSource, DiffState, KeyEvent } from "../types";

export type DiffKeyAction = "close" | "refresh" | "commit" | "push" | "pull" | "toggle-source" | "layout-changed";

const SPLIT_MIN_PATCH_WIDTH = 60;
const WHEEL_STEP = 3;
const pendingGState = new WeakMap<DiffState, boolean>();

function ensureFileVisible(fileScroll: number, selectedIndex: number, viewportHeight: number, totalFiles: number): number {
  const safeViewport = Math.max(1, viewportHeight);
  let next = clampScroll(fileScroll, totalFiles, safeViewport);
  if (selectedIndex < next) next = selectedIndex;
  else if (selectedIndex >= next + safeViewport) next = selectedIndex - safeViewport + 1;
  return clampScroll(next, totalFiles, safeViewport);
}

export function effectiveDiffLayout(layout: DiffLayout, patchWidth: number): DiffLayout {
  if (layout === "split" && patchWidth < SPLIT_MIN_PATCH_WIDTH) return "unified";
  return layout;
}

export function createDiffState(initialLayout: DiffLayout = DEFAULT_CLI_PREFS.diffLayout): DiffState {
  return {
    layout: initialLayout,
    source: "working",
    showFiles: true,
    focus: "patch",
    files: [],
    stats: { files: 0, additions: 0, deletions: 0 },
    truncated: false,
    selectedIndex: 0,
    fileScroll: 0,
    patchScroll: 0,
    reviewed: new Set<string>(),
    loading: false,
    error: null,
    branch: null,
    ahead: 0,
    behind: 0,
    runId: null,
    lastLoadedAt: null,
  };
}

export function currentDiffFile(state: DiffState): DiffFile | null {
  if (state.files.length === 0) return null;
  return state.files[Math.max(0, Math.min(state.selectedIndex, state.files.length - 1))] ?? null;
}

export function diffTotalRows(state: DiffState, layoutOverride?: DiffLayout): number {
  const file = currentDiffFile(state);
  if (!file) return 0;
  const layout = layoutOverride ?? state.layout;
  return layout === "split" ? buildSplitRows(file).length : buildUnifiedRows(file).length;
}

export function toggleDiffLayout(state: DiffState): DiffState {
  return {
    ...state,
    layout: state.layout === "split" ? "unified" : "split",
    patchScroll: 0,
  };
}

export function toggleDiffFiles(state: DiffState): DiffState {
  const showFiles = !state.showFiles;
  return {
    ...state,
    showFiles,
    focus: !showFiles && state.focus === "files" ? "patch" : state.focus,
  };
}

export function toggleDiffFocus(state: DiffState): DiffState {
  if (!state.showFiles) return state.focus === "patch" ? state : { ...state, focus: "patch" };
  return {
    ...state,
    focus: state.focus === "files" ? "patch" : "files",
  };
}

export function selectDiffFile(state: DiffState, index: number, fileViewportHeight?: number): DiffState {
  if (state.files.length === 0) {
    return { ...state, selectedIndex: 0, fileScroll: 0, patchScroll: 0 };
  }
  const selectedIndex = Math.max(0, Math.min(index, state.files.length - 1));
  const fileScroll = fileViewportHeight
    ? ensureFileVisible(state.fileScroll, selectedIndex, fileViewportHeight, state.files.length)
    : state.fileScroll;
  return {
    ...state,
    selectedIndex,
    fileScroll,
    patchScroll: 0,
  };
}

export function stepDiffFile(state: DiffState, delta: number, fileViewportHeight?: number): DiffState {
  if (state.files.length === 0) return state;
  return selectDiffFile(state, state.selectedIndex + delta, fileViewportHeight);
}

export function markDiffReviewed(state: DiffState, advance = true, fileViewportHeight?: number): DiffState {
  const file = currentDiffFile(state);
  if (!file) return state;
  const reviewed = new Set(state.reviewed);
  if (reviewed.has(file.path)) {
    reviewed.delete(file.path);
    return { ...state, reviewed };
  }
  reviewed.add(file.path);
  let next: DiffState = { ...state, reviewed };
  if (advance && state.files.length > 1) {
    for (let offset = 1; offset < state.files.length; offset++) {
      const idx = (state.selectedIndex + offset) % state.files.length;
      const candidate = state.files[idx];
      if (candidate && !reviewed.has(candidate.path)) {
        next = selectDiffFile(next, idx, fileViewportHeight);
        break;
      }
    }
  }
  return next;
}

export function scrollDiff(state: DiffState, delta: number, viewportHeight: number, layoutOverride?: DiffLayout): DiffState {
  if (state.focus === "files" && state.showFiles) {
    return {
      ...state,
      fileScroll: clampScroll(state.fileScroll + delta, state.files.length, viewportHeight),
    };
  }
  const total = diffTotalRows(state, layoutOverride);
  return {
    ...state,
    patchScroll: clampScroll(state.patchScroll + delta, total, viewportHeight),
  };
}

export function setDiffScrollEdge(
  state: DiffState,
  edge: "top" | "bottom",
  viewportHeight: number,
  layoutOverride?: DiffLayout,
): DiffState {
  if (state.focus === "files" && state.showFiles) {
    const fileScroll = edge === "top" ? 0 : clampScroll(state.files.length, state.files.length, viewportHeight);
    return { ...state, fileScroll };
  }
  const total = diffTotalRows(state, layoutOverride);
  const patchScroll = edge === "top" ? 0 : clampScroll(total, total, viewportHeight);
  return { ...state, patchScroll };
}

export function applyDiffPayload(
  state: DiffState,
  payload: {
    patch: string;
    truncated: boolean;
    branch?: string | null;
    ahead?: number;
    behind?: number;
    source: DiffSource;
    runId?: string | null;
  },
): DiffState {
  const prevPath = currentDiffFile(state)?.path ?? null;
  const parsed = parseUnifiedDiff(payload.patch, LAYOUT.maxPatchLines);
  const validPaths = new Set(parsed.files.map((file) => file.path));
  const reviewed = new Set<string>();
  for (const path of state.reviewed) {
    if (validPaths.has(path)) reviewed.add(path);
  }
  let selectedIndex = 0;
  if (prevPath) {
    const found = parsed.files.findIndex((file) => file.path === prevPath);
    if (found !== -1) selectedIndex = found;
  }
  const sameFile = prevPath !== null && parsed.files[selectedIndex]?.path === prevPath;
  return {
    ...state,
    source: payload.source,
    runId: payload.runId !== undefined ? payload.runId : state.runId,
    files: parsed.files,
    stats: parsed.stats,
    truncated: payload.truncated || parsed.truncated,
    selectedIndex,
    fileScroll: parsed.files.length === 0 ? 0 : Math.min(state.fileScroll, Math.max(0, parsed.files.length - 1)),
    patchScroll: sameFile ? state.patchScroll : 0,
    reviewed,
    loading: false,
    error: null,
    branch: payload.branch !== undefined ? payload.branch : state.branch,
    ahead: payload.ahead !== undefined ? payload.ahead : state.ahead,
    behind: payload.behind !== undefined ? payload.behind : state.behind,
    lastLoadedAt: Date.now(),
  };
}

export async function loadDiff(
  client: TesseractClient,
  projectId: string,
  source: DiffSource,
  runId: string | null,
  state: DiffState,
  signal?: AbortSignal,
): Promise<DiffState> {
  if (source === "run" && !runId) {
    return {
      ...state,
      source,
      runId: null,
      files: [],
      stats: { files: 0, additions: 0, deletions: 0 },
      truncated: false,
      selectedIndex: 0,
      fileScroll: 0,
      patchScroll: 0,
      loading: false,
      error: TUI_LABELS.status.noRunChanges,
    };
  }
  try {
    const reqOpts = signal ? { signal } : undefined;
    const [diff, git] = await Promise.all([
      source === "run" ? client.getAgentRunChanges(runId!, reqOpts) : client.getProjectGitDiff(projectId, reqOpts),
      client.getProjectGit(projectId, reqOpts).catch(() => null),
    ]);
    return applyDiffPayload(state, {
      patch: diff.patch,
      truncated: diff.truncated,
      branch: git ? git.branch : state.branch,
      ahead: git ? git.ahead : state.ahead,
      behind: git ? git.behind : state.behind,
      source,
      runId,
    });
  } catch (error) {
    return {
      ...state,
      source,
      runId,
      loading: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function runDiffGitAction(
  client: TesseractClient,
  projectId: string,
  action: "pull" | "push" | "commit",
  message?: string,
  signal?: AbortSignal,
): Promise<{ summary: string }> {
  const trimmed = message?.trim() ?? "";
  if (action === "commit" && !trimmed) {
    throw new Error(TUI_LABELS.status.gitEmptyMessage);
  }
  const body = action === "commit" ? { action, message: trimmed } : { action };
  const result = await client.runProjectGit(projectId, body, signal ? { signal } : undefined);
  const outputLines = result.output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const fallback =
    action === "commit"
      ? TUI_LABELS.status.committed(trimmed)
      : action === "push"
        ? TUI_LABELS.status.pushed
        : TUI_LABELS.status.pulled;
  return { summary: outputLines[outputLines.length - 1] ?? fallback };
}

export function handleDiffKey(
  state: DiffState,
  ev: KeyEvent,
  viewportHeight: number,
  opts?: { sidebarWidth?: number; effectiveLayout?: DiffLayout },
): { state: DiffState; action?: DiffKeyAction; handled: boolean } {
  const wasPendingG = pendingGState.get(state) ?? false;
  const layout = opts?.effectiveLayout ?? state.layout;
  const fileViewport = Math.max(1, viewportHeight);
  const patchViewport = Math.max(1, viewportHeight);

  if (ev.mouse) {
    if (ev.mouse.kind === "wheel_up" || ev.mouse.kind === "wheel_down") {
      const delta = ev.mouse.kind === "wheel_up" ? -WHEEL_STEP : WHEEL_STEP;
      const inSidebar = state.showFiles && Boolean(opts?.sidebarWidth) && ev.mouse.x <= opts!.sidebarWidth!;
      if (inSidebar) {
        return {
          state: { ...state, fileScroll: clampScroll(state.fileScroll + delta, state.files.length, fileViewport) },
          handled: true,
        };
      }
      return {
        state: { ...state, patchScroll: clampScroll(state.patchScroll + delta, diffTotalRows(state, layout), patchViewport) },
        handled: true,
      };
    }
    return { state, handled: false };
  }

  const clearG = (next: DiffState): DiffState => {
    if (!wasPendingG) return next;
    const copy = { ...next };
    pendingGState.delete(copy);
    return copy;
  };

  if (ev.name === "escape" || (!ev.ctrl && !ev.alt && !ev.meta && ev.name === "q")) {
    return { state: clearG(state), action: "close", handled: true };
  }

  if (ev.ctrl && ev.name === "d") {
    const half = Math.max(1, Math.floor(patchViewport / 2));
    return {
      state: clearG({ ...state, patchScroll: clampScroll(state.patchScroll + half, diffTotalRows(state, layout), patchViewport) }),
      handled: true,
    };
  }
  if (ev.ctrl && ev.name === "u") {
    const half = Math.max(1, Math.floor(patchViewport / 2));
    return {
      state: clearG({ ...state, patchScroll: clampScroll(state.patchScroll - half, diffTotalRows(state, layout), patchViewport) }),
      handled: true,
    };
  }
  if (ev.name === "pagedown") {
    const half = Math.max(1, Math.floor(patchViewport / 2));
    return {
      state: clearG({ ...state, patchScroll: clampScroll(state.patchScroll + half, diffTotalRows(state, layout), patchViewport) }),
      handled: true,
    };
  }
  if (ev.name === "pageup") {
    const half = Math.max(1, Math.floor(patchViewport / 2));
    return {
      state: clearG({ ...state, patchScroll: clampScroll(state.patchScroll - half, diffTotalRows(state, layout), patchViewport) }),
      handled: true,
    };
  }

  if (ev.alt && ev.name === "down") {
    return { state: clearG(stepDiffFile(state, 1, fileViewport)), handled: true };
  }
  if (ev.alt && ev.name === "up") {
    return { state: clearG(stepDiffFile(state, -1, fileViewport)), handled: true };
  }

  if (!ev.ctrl && !ev.alt && !ev.meta) {
    if (ev.name === "v") return { state: clearG(toggleDiffLayout(state)), action: "layout-changed", handled: true };
    if (ev.name === "d") return { state: clearG(state), action: "toggle-source", handled: true };
    if (ev.name === "f") return { state: clearG(toggleDiffFiles(state)), handled: true };
    if (ev.name === "m") return { state: clearG(markDiffReviewed(state, true, fileViewport)), handled: true };
    if (ev.name === "n") return { state: clearG(stepDiffFile(state, 1, fileViewport)), handled: true };
    if (ev.name === "p") return { state: clearG(stepDiffFile(state, -1, fileViewport)), handled: true };
    if (ev.name === "r") return { state: clearG(state), action: "refresh", handled: true };
    if (ev.name === "c") return { state: clearG(state), action: "commit", handled: true };
    if (ev.name === "s") return { state: clearG(state), action: "push", handled: true };
    if (ev.name === "l") return { state: clearG(state), action: "pull", handled: true };

    if (ev.name === "tab") return { state: clearG(toggleDiffFocus(state)), handled: true };
    if (ev.name === "left" || ev.name === "h") {
      if (!state.showFiles) return { state: clearG(state), handled: false };
      return { state: clearG({ ...state, focus: "files" }), handled: true };
    }
    if (ev.name === "right") {
      if (!state.showFiles) return { state: clearG(state), handled: false };
      return { state: clearG({ ...state, focus: "patch" }), handled: true };
    }

    if (ev.name === "j" || ev.name === "down") {
      if (state.focus === "files" && state.showFiles) {
        return { state: clearG(stepDiffFile(state, 1, fileViewport)), handled: true };
      }
      return { state: clearG(scrollDiff(state, 1, patchViewport, layout)), handled: true };
    }
    if (ev.name === "k" || ev.name === "up") {
      if (state.focus === "files" && state.showFiles) {
        return { state: clearG(stepDiffFile(state, -1, fileViewport)), handled: true };
      }
      return { state: clearG(scrollDiff(state, -1, patchViewport, layout)), handled: true };
    }

    if (ev.name === "G" || (ev.shift && ev.name === "g") || ev.name === "end") {
      if (state.focus === "files" && state.showFiles) {
        const last = selectDiffFile(state, state.files.length - 1, fileViewport);
        return { state: clearG(setDiffScrollEdge(last, "bottom", fileViewport, layout)), handled: true };
      }
      return { state: clearG(setDiffScrollEdge(state, "bottom", patchViewport, layout)), handled: true };
    }

    if (ev.name === "home") {
      if (state.focus === "files" && state.showFiles) {
        const first = selectDiffFile(state, 0, fileViewport);
        return { state: clearG(setDiffScrollEdge(first, "top", fileViewport, layout)), handled: true };
      }
      return { state: clearG(setDiffScrollEdge(state, "top", patchViewport, layout)), handled: true };
    }

    if (ev.name === "g" && !ev.shift) {
      if (wasPendingG) {
        if (state.focus === "files" && state.showFiles) {
          const first = selectDiffFile(state, 0, fileViewport);
          return { state: clearG(setDiffScrollEdge(first, "top", fileViewport, layout)), handled: true };
        }
        return { state: clearG(setDiffScrollEdge(state, "top", patchViewport, layout)), handled: true };
      }
      const armed = { ...state };
      pendingGState.set(armed, true);
      return { state: armed, handled: true };
    }
  }

  return { state: clearG(state), handled: false };
}
