const IMAGE_PATH = /(?<![\w./~-])\/(?:[\w.@+-]+\/)*[\w.@+ -]*[\w@+-]\.(?:png|jpe?g|gif|webp)(?![\w/])/gi;
const MAX_IMAGES = 6;

/** Absolute image file paths an agent reply mentions, in order, without repeats. */
export function extractImagePaths(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(IMAGE_PATH)) {
    found.add(match[0]);
    if (found.size >= MAX_IMAGES) break;
  }
  return [...found];
}
