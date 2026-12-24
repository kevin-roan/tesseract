/** Markdown as plain text, for places that cannot render it (notifications, the inbox, the island). */
export function plainText(markdown: string): string {
  const code: string[] = [];
  // Code is set aside so the emphasis rules leave globs and identifiers inside it alone.
  const keep = (text: string): string => `\u0000${code.push(text) - 1}\u0000`;
  return markdown
    .replace(/^[ \t]*(```|~~~).*$/gm, "")
    .replace(/`([^`\n]+)`/g, (_, text: string) => keep(text))
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, "$1")
    .replace(/^[ \t]*\|?(?:[ \t]*:?-{3,}:?[ \t]*\|)+(?:[ \t]*:?-{3,}:?)?[ \t]*$/gm, "")
    .replace(/^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/gm, "")
    .replace(/^[ \t]*\|(.*?)\|?[ \t]*$/gm, (_, row: string) => row.split("|").map((cell) => cell.trim()).join(" · "))
    .replace(/^[ \t]*(?:>[ \t]*)+/gm, "")
    .replace(/^[ \t]*(?:#{1,6}|[-*+])[ \t]+/gm, "")
    .replace(/(\*\*|~~)(?=\S)(.*?\S)\1/g, "$2")
    .replace(/(?<![\w*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\w*])/g, "$1")
    .replace(/(?<!\w)(__|_)(?=[^\s_])(.*?[^\s_])\1(?!\w)/g, "$2")
    // Snippets are cut at a length, which can leave an opening marker without its pair.
    .replace(/\*\*|`/g, "")
    .replace(/\u0000(\d+)\u0000/g, (_, index: string) => code[Number(index)] ?? "");
}
