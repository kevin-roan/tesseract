import type { Tone } from "../../theme/colors";
import type { IconName } from "../../theme/icons";

export const ALL = "";

export const FILE_VIEWS = ["shared", "builds"] as const;
export type FileView = (typeof FILE_VIEWS)[number];
export const DEFAULT_VIEW: FileView = "shared";

export const REFRESH_INTERVAL_MS = 30_000;
export const TAILDROP_TIMEOUT_MS = 120_000;
export const RECEIVED_SOURCE = "received";
export const RECEIVED_GROUP_KEY = "received-files";
export const ROW_STAGGER_LIMIT = 20;
export const BAND_ICON: IconName = "project";
export const RECEIVED_ICON: IconName = "inbox";
export const SHARED_EMPTY_ICON: IconName = "files";
export const BUILDS_EMPTY_ICON: IconName = "builds";
export const ERROR_ICON: IconName = "warning";
export const FALLBACK_FILE_NAME = "artifact";
export const OUTPUT_PLATFORM_HIDDEN = "file";

export const SOURCE_TONES: Record<"build" | "agent", Tone> = { build: "neutral", agent: "info" };

export const FILE_ICONS: Readonly<Record<string, IconName>> = {
  apk: "smartphone",
  aab: "smartphone",
  ipa: "smartphone",
  appimage: "app-window",
  exe: "app-window",
  msi: "app-window",
  dmg: "app-window",
  deb: "app-window",
  rpm: "app-window",
  zip: "file-archive",
  tar: "file-archive",
  gz: "file-archive",
  tgz: "file-archive",
  xz: "file-archive",
  "7z": "file-archive",
  pdf: "file-pdf",
  md: "file-pdf",
  txt: "file-pdf",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  svg: "image",
  mp3: "audio",
  wav: "audio",
  ogg: "audio",
  m4a: "audio",
  html: "file-code",
  js: "file-code",
  ts: "file-code",
  json: "file-code",
  css: "file-code",
  py: "file-code",
};

export const DEFAULT_FILE_ICON: IconName = "file";

/** Logo slugs from `theme/logos`. */
export const FILE_LOGOS: Readonly<Record<string, string>> = {
  apk: "android",
  aab: "android",
  ipa: "apple",
  dmg: "apple",
  appimage: "linux",
  deb: "linux",
  rpm: "linux",
  exe: "windows",
  msi: "windows",
  js: "javascript",
  py: "python",
};

/** Indexes into the theme's `--to-tint-*` hues. */
export const TINTS = { blue: 0, green: 1, purple: 2, orange: 3, red: 4, cyan: 5, yellow: 6 } as const;

export const LOGO_TINTS: Readonly<Record<string, number>> = {
  android: TINTS.green,
  linux: TINTS.yellow,
  windows: TINTS.blue,
  javascript: TINTS.yellow,
  python: TINTS.blue,
};

export const EXTENSION_TINTS: Readonly<Record<string, number>> = {
  pdf: TINTS.red,
  html: TINTS.orange,
  css: TINTS.purple,
  json: TINTS.yellow,
};

export const ICON_TINTS: Partial<Record<IconName, number>> = {
  "file-archive": TINTS.orange,
  "file-pdf": TINTS.blue,
  "file-code": TINTS.blue,
  image: TINTS.purple,
  audio: TINTS.cyan,
};

export const SHA256_HEADER = "x-content-sha256";
