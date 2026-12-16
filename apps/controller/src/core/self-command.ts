import { existsSync } from "node:fs";
import { join } from "node:path";

const ENTRY = join(import.meta.dir, "..", "index.ts");

/** How this binary re-invokes itself: `bun <src/index.ts>` from a checkout, the executable itself when compiled. */
export function selfCommand(): string[] {
  return import.meta.dir.startsWith("/$bunfs") || !existsSync(ENTRY) ? [process.execPath] : [process.execPath, ENTRY];
}
