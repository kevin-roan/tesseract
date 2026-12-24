import type { ComposerOption } from "./options";

/** A project picked in a composer; `id` null means the user chose to go without one. Project ids only mean something on their own machine. */
export type ProjectChoice = { id: string | null; label: string | null; sandboxId: string | null };

/**
 * The picked project as the active machine knows it, or undefined when the pick no longer applies there.
 * The composer outlives a machine switch, so a project the machine does not have is matched by name when exactly one fits.
 */
export function resolveProjectChoice(
  choice: ProjectChoice | undefined,
  sandboxId: string | null,
  options: readonly ComposerOption[] = [],
): string | null | undefined {
  if (!choice) return undefined;
  const here = choice.sandboxId === sandboxId;
  if (choice.id === null) return here ? null : undefined;
  if (options.some((option) => option.id === choice.id)) return choice.id;
  /** Nothing to check against until the projects load. */
  if (options.length === 0) return here ? choice.id : undefined;
  const named = options.filter((option) => option.label === choice.label);
  return named.length === 1 ? named[0]?.id : undefined;
}
