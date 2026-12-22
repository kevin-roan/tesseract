import type { DesktopModifier, DesktopKey, DesktopSource } from "@tesseract/protocol";
import type { Icon } from "phosphor-react-native";

import type { Tone } from "@/lib/tone";

export type DesktopNotice = { id: string; tone: Tone; title?: string; message: string };

export type DesktopSections = { screens: DesktopSource[]; windows: DesktopSource[] };

/** What a tap on a source asks for. */
export type DesktopAccess = "view" | "control";

/** Where a page is shown; each one loads its own URL, since a URL carries a single-use ticket. */
export type DesktopSurface = "screen" | "float";

export type NetworkQuality = "good" | "fair" | "poor";

export type DesktopBadge = { label: string; tone: Tone };

export type DesktopShortcut = { id: string; label: string; key: DesktopKey; modifiers: readonly DesktopModifier[]; icon?: Icon };

export type DesktopModifierKey = { modifier: DesktopModifier; label: string };
