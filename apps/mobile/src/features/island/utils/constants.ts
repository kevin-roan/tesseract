export const RUN_TITLE_MAX = 60;
export const USAGE_DAYS = 7;
export const ACTIVITY_UPDATE_THROTTLE_MS = 1000;
export const ACTIVITY_END_GRACE_MS = 5000;
export const ELAPSED_TICK_MS = 1000;
export const CAPTURE_HIDE_DELAY_MS = 80;
export const MIN_CROP_SIZE = 48;
export const CROP_HANDLE_SIZE = 28;
export const INITIAL_CROP_INSET = 0.1;
export const CAPTURE_IMAGE_MIME_TYPE = "image/png";
export const RECENT_CHATS_LIMIT = 5;
export const ISLAND_ROUTE = "/island";
export const CORNERS = ["topLeft", "topRight", "bottomLeft", "bottomRight"] as const;
export const ISLAND_PLACEMENTS = [...CORNERS, "hidden"] as const;
export const DEFAULT_ISLAND_PLACEMENT = "bottomRight";
export const DEFAULT_ISLAND_DOCK = { edge: "right", offset: 1 } as const;
export const EDGES = ["left", "right", "top", "bottom"] as const;
export const ISLAND_CAPSULE_WIDTH = 120;
export const ISLAND_CAPSULE_HEIGHT = 44;
export const ISLAND_PANEL_HEIGHT = 200;
/** Height the page dots add to the panel when more than one task can be swiped through. */
export const ISLAND_PAGER_DOTS_HEIGHT = 18;
export const ISLAND_PANEL_MAX_WIDTH = 420;
export const ISLAND_PANEL_ENTER_SCALE = 0.96;
/** Seconds of fling velocity added to where the island lands. */
export const ISLAND_ORB_FLING_PROJECTION = 0.12;
/** Offsets this close to an edge's end settle into the corner. */
export const ISLAND_ORB_CORNER_SNAP = 0.08;
/** How much the capsule grows while it is held and dragged. */
export const ISLAND_ORB_LIFT_SCALE = 1.04;
/** Finger travel before a press on the capsule turns into a drag. */
export const ISLAND_ORB_DRAG_SLOP = 6;
/** Room kept above the bottom safe area so the capsule clears the tab bar. */
export const ISLAND_ORB_BOTTOM_CLEARANCE = 64;
/** Smallest shrink for the panel's headline before it would truncate. */
export const HEADLINE_MIN_FONT_SCALE = 0.6;
/** How much a crop corner grows while it is being dragged. */
export const CROP_HANDLE_GRAB_SCALE = 1.25;

export const CAPTURE_TITLES: Record<"source" | "crop" | "text", string> = { source: "Capture", crop: "Crop", text: "Grab text" };

export const CAPTURE_COPY = {
  sourceSubtitle: "Where should the image come from?",
  sources: "Capture source",
  capture: "Capture",
  close: "Close",
  dismiss: "Dismiss",
  cropHint: "Drag the box or its corners to choose the part to keep.",
  useImage: "Use image",
  grabText: "Grab text",
  skip: "Skip crop",
  textLabel: "Recognized text",
  textHint: "Fix anything the recognizer got wrong before attaching it.",
  useText: "Use text",
} as const;

export const ATTACH_COPY = { title: "Attach to", projects: "Projects", chats: "Recent chats" } as const;

export const ISLAND_COPY = {
  capture: "Capture",
  collapse: "Collapse",
  dismiss: "Dismiss",
  openChat: "Open chat",
  openTerminal: "Open terminal",
  hint: "Shows running work and controls",
  chatHint: "Opens the chat",
  swipeHint: "Swipe the task left or right to switch",
  attach: (count: number) => (count === 1 ? "Attach shared item" : `Attach ${count} shared items`),
  stop: (title: string) => `Stop ${title}`,
  page: (page: number, total: number) => `Task ${page} of ${total}`,
  files: (count: number) => (count === 1 ? "1 file" : `${count} files`),
} as const;
