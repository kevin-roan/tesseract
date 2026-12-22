import type { IslandAttach } from "@/modules/tesseract-island";

/** Launch options of the Android window; the same shape arrives as events while it stays open. */
export type FloatingWindowProps = {
  runId?: string | null;
  attach?: IslandAttach | null;
  /** The app's own screen is mounted in this process, so its app-wide bridges are too. */
  mainAlive?: boolean;
};
