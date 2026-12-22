export const PREFERENCES_SHEET = { width: 1040, height: 720, viewportMargin: 32 } as const;

export const PREFERENCES_TOAST_SCOPE = "preferences";

export const PREFERENCES_TOAST_MS = { default: 5000, failure: 6000 } as const;

export const PAGE_SWITCH = { durationMs: 160, offsetY: 4 } as const;

export const NAV_KEYS = { previous: "ArrowUp", next: "ArrowDown", first: "Home", last: "End" } as const;

export const NAV_SELECTION_LAYOUT_ID = "preferences-nav-selection";

export const SEARCH_KEY = "/";

export const SEARCH_ENTRIES_PER_SECTION = 6;

export const EDITABLE_SELECTOR = "input, textarea, select, [contenteditable='true']";

export const REVEALED_ATTRIBUTE = "data-revealed";

export const NAV_INITIAL_FOCUS = { selector: '[role="tab"][aria-selected="true"]' } as const;
