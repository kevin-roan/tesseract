export type CycleStep = 1 | -1;

/** The item after (or before) `current`, wrapping around; an unknown `current` starts at the first (or last). */
export function cycle<T>(items: readonly T[], current: T | null, step: CycleStep): T | null {
  if (items.length === 0) return null;
  const at = current === null ? -1 : items.indexOf(current);
  if (at === -1) return items.at(step === 1 ? 0 : -1) ?? null;
  return items[(at + step + items.length) % items.length] ?? null;
}
