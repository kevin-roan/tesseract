function stripInline(line: string): string {
  const codeSpans: string[] = [];
  const masked = line.replace(/`([^`\n]+)`/g, (_match, code: string) => {
    const token = `\u0000CODE${codeSpans.length}\u0000`;
    codeSpans.push(code);
    return token;
  });

  const stripped = masked
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1$2")
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, "$1$2");

  return stripped.replace(/\u0000CODE(\d+)\u0000/g, (_match, index: string) => codeSpans[Number(index)] ?? "");
}

function formatBlockLine(line: string): string | null {
  if (/^\s*([-*_])\1{2,}\s*$/.test(line)) return "";

  const heading = line.match(/^\s{0,3}#{1,6}\s+(.*)$/);
  if (heading) return stripInline(heading[1]);

  const quote = line.match(/^\s{0,3}>\s?(.*)$/);
  if (quote) return stripInline(quote[1]);

  const bullet = line.match(/^(\s*)[-*+]\s+(.*)$/);
  if (bullet) return `${bullet[1]}• ${stripInline(bullet[2])}`;

  const ordered = line.match(/^(\s*\d+\.)\s+(.*)$/);
  if (ordered) return `${ordered[1]} ${stripInline(ordered[2])}`;

  if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) return null;

  if (/^\s*\|.*\|\s*$/.test(line)) {
    return line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => stripInline(cell.trim()))
      .join(" | ");
  }

  return stripInline(line);
}

export function markdownToPlainText(markdown: string): string {
  const blocks = markdown.split(/(```[\s\S]*?```)/g);
  const output: string[] = [];

  for (const block of blocks) {
    if (block.startsWith("```") && block.endsWith("```") && block.length >= 6) {
      const inner = block.replace(/^```[^\n]*\n?/, "").replace(/\n?```$/, "");
      output.push(inner);
      continue;
    }

    const lines = block
      .split("\n")
      .map(formatBlockLine)
      .filter((line): line is string => line !== null);
    output.push(lines.join("\n"));
  }

  return output
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
