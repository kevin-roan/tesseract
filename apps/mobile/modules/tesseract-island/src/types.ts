export type IslandRunState = "running" | "completed" | "failed" | "cancelled";

export type IslandRun = {
  id: string;
  title: string;
  project: string | null;
  state: IslandRunState;
  startedAt: string;
  tokens: number | null;
  /** The run waits for the user to answer a question. */
  waiting?: boolean;
  /** Start of the agent's latest reply, one line. */
  reply?: string | null;
  /** The pending question when a single tap can answer it; anything richer is answered in the chat. */
  question?: IslandQuestion | null;
  /** Tool calls so far. */
  steps?: number;
  /** What the agent is doing now, e.g. "Editing index.ts". */
  step?: string;
};

export type IslandQuestion = {
  id: string;
  text: string;
  options: string[];
};

export type IslandCommand = {
  id: string;
  label: string;
  project: string | null;
  state: string;
};

export type IslandUsage = {
  todayTokens: number;
  weekTokens: number;
  runsToday: number;
  messagesToday: number;
};

/** Everything the Live Activity (iOS) or ongoing notification (Android) renders. */
export type IslandState = {
  sandboxId: string;
  sandboxName: string;
  runs: IslandRun[];
  commands: IslandCommand[];
  usage: IslandUsage;
  updatedAt: string;
};

export type IslandActionKind = "stop" | "capture" | "open" | "share" | "chat" | "ask" | "answer";

/** What the floating chat starts with when it opens from a button outside the app. */
export type IslandAttach = "photos" | "camera" | "files" | "voice";

/** A button tap on the island, notification or share sheet that the app has to handle. */
export type IslandAction = {
  action: IslandActionKind;
  runId?: string;
  /** Set when the native side waits for `completeAction(id, …)`. */
  id?: string;
  /** `ask`: the prompt of the new chat. */
  text?: string;
  /** `ask`: files to attach, readable by the app. */
  uris?: string[];
  /** `chat`: what to open the composer with. */
  attach?: IslandAttach;
  /** `answer`: the question and the picked option or typed text. */
  questionId?: string;
  answer?: string;
};

export type IslandActionResult = {
  ok: boolean;
  /** One line shown by the system (Shortcuts dialog, notification). */
  message: string;
};

export type OverlayOptions = {
  /** Shaking the phone opens the chat from any app. */
  shake: boolean;
};

export type IslandTokenKind = "activity" | "push-to-start";

export type IslandPushToken = {
  kind: IslandTokenKind;
  token: string;
  activityId: string | null;
};

export type SharedItemKind = "image" | "text" | "url" | "file";

/** One thing handed to the app by the share extension (iOS) or a share intent (Android). */
export type SharedItem = {
  id: string;
  kind: SharedItemKind;
  uri: string | null;
  text: string | null;
  name: string;
  mimeType: string;
  sizeBytes: number | null;
  createdAt: string;
};

export type CapturedImage = {
  uri: string;
  width: number;
  height: number;
};

/** Rectangle in image pixels. */
export type CropRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type TextBlock = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type RecognizedText = {
  text: string;
  blocks: TextBlock[];
};

export type ScreenCaptureSource = "app" | "screen";

/** Opaque `#RRGGBB` colors of the app theme the widgets are drawn in. */
export type WidgetPalette = {
  background: string;
  surface: string;
  border: string;
  track: string;
  text: string;
  secondary: string;
  tertiary: string;
  accent: string;
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  /** Vivid theme hues for icons, bars and washes; `onVivid` reads on all of them. */
  red: string;
  orange: string;
  yellow: string;
  green: string;
  cyan: string;
  blue: string;
  purple: string;
  onVivid: string;
};

export type WidgetTask = {
  id: string;
  title: string;
  project: string | null;
  /** What it is doing now, one line. */
  detail: string;
  startedAt: string | null;
  waiting: boolean;
  /** 0-1; null when the task reports none. */
  progress: number | null;
  link: string;
};

export type WidgetChatState = "running" | "attention" | "succeeded" | "failed" | "idle";

export type WidgetChat = {
  id: string;
  title: string;
  place: string | null;
  state: WidgetChatState;
  updatedAt: string;
  link: string;
};

export type WidgetTone = "ok" | "warning" | "danger";

/** One Claude plan window. The native side shows it empty once `resetsAt` has passed. */
export type WidgetLimit = {
  id: string;
  label: string;
  ratio: number;
  tone: WidgetTone;
  resetsAt: string | null;
};

export type WidgetGauge = { id: "cpu" | "memory" | "disk"; label: string; ratio: number; detail: string };

export type WidgetDay = { label: string; ratio: number };

/** Everything the home and lock screen widgets render. Labels are ready to draw, except those that depend on the time. */
export type WidgetSnapshot = {
  version: 1;
  updatedAt: string;
  machine: string;
  palettes: { light: WidgetPalette; dark: WidgetPalette };
  tasks: WidgetTask[];
  /** All running tasks, also those left out of `tasks`. */
  taskCount: number;
  chats: WidgetChat[];
  limits: WidgetLimit[];
  gauges: WidgetGauge[];
  /** CPU load over the last hour, oldest first, 0-1. */
  cpuHistory: number[];
  usage: { tokensToday: string; tokensWeek: string; sessionsToday: number; messagesToday: number; days: WidgetDay[] };
};

export type IslandEvents = {
  onIslandAction: (event: IslandAction) => void;
  onPushToken: (event: IslandPushToken) => void;
  onSharedItems: (event: { count: number }) => void;
  onOverlayChange: (event: { running: boolean }) => void;
};
