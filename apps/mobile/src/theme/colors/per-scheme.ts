import type { ThemeId } from '@tesseract/protocol/themes';

/** Builds a table once per theme, the first time that theme is drawn. */
export function perScheme<T>(build: (scheme: ThemeId) => T): (scheme: ThemeId) => T {
  const cache = new Map<ThemeId, T>();
  return (scheme) => {
    const cached = cache.get(scheme);
    if (cached) return cached;
    const table = build(scheme);
    cache.set(scheme, table);
    return table;
  };
}
