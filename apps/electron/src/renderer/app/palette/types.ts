import type { ForkOrigin } from "../../components/ForkedFrom";
import type { LucideIcon } from "lucide-react";
import type { IconName } from "../../theme/icons";

export interface PaletteCommand {
  id: string;
  title: string;
  group: string;
  icon?: IconName;
  glyph?: LucideIcon;
  subtitle?: string;
  /** The title names a project: blank in incognito. */
  redact?: boolean;
  /** The subtitle names a project: blank in incognito. */
  redactSubtitle?: boolean;
  /** Where a forked chat came from. */
  fork?: ForkOrigin | null;
  /** Second line: the text that matched. */
  excerpt?: string;
  keywords?: readonly string[];
  shortcut?: string;
  run(): void;
}

export type MatchRange = readonly [start: number, end: number];

export interface PaletteResult {
  command: PaletteCommand;
  score: number;
  ranges: MatchRange[];
  excerptRanges?: MatchRange[];
}

export interface PaletteSection {
  group: string;
  results: PaletteResult[];
}
