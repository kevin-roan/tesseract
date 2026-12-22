const RANK = { exactName: 0, namePrefix: 1, nameMatch: 2, pathMatch: 3, letters: 4 } as const;

function hasLettersInOrder(text: string, query: string): boolean {
  let from = 0;
  for (const letter of query) {
    const index = text.indexOf(letter, from);
    if (index === -1) return false;
    from = index + letter.length;
  }
  return true;
}

function rankOf(path: string, query: string): number | null {
  const lower = path.toLowerCase();
  const name = lower.slice(lower.lastIndexOf("/") + 1);
  if (name === query) return RANK.exactName;
  if (name.startsWith(query)) return RANK.namePrefix;
  if (name.includes(query)) return RANK.nameMatch;
  if (lower.includes(query)) return RANK.pathMatch;
  return hasLettersInOrder(lower, query) ? RANK.letters : null;
}

/** `paths` matching `query`, best first; equal matches put shallow, then short paths first. */
export function rankFiles(paths: readonly string[], query: string): string[] {
  const needle = query.trim().toLowerCase();
  return paths
    .flatMap((path) => {
      const rank = rankOf(path, needle);
      return rank === null ? [] : [{ path, rank, depth: path.split("/").length }];
    })
    .sort((a, b) => a.rank - b.rank || a.depth - b.depth || a.path.length - b.path.length || (a.path < b.path ? -1 : 1))
    .map((entry) => entry.path);
}
