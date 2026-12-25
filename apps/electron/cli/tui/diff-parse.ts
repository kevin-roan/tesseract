import { LAYOUT } from "./constants";
import type { DiffFile, DiffFileStatus, DiffHunk, DiffLine, DiffSpan, DiffSplitRow, DiffStats } from "./types";

const HUNK_HEADER_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: ?(.*))?$/;
const TOKEN_RE = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu;
const MAX_LCS_CELLS = 16_384;

const STATUS_GLYPHS: Record<DiffFileStatus, string> = {
  modified: "M",
  added: "A",
  deleted: "D",
  renamed: "R",
  binary: "B",
  untracked: "?",
};

export function fileStatusGlyph(status: DiffFileStatus): string {
  return STATUS_GLYPHS[status];
}

function unquoteGitPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('"') || !trimmed.endsWith('"') || trimmed.length < 2) {
    return trimmed;
  }
  const inner = trimmed.slice(1, -1);
  const bytes: number[] = [];
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]!;
    if (ch !== "\\" || i + 1 >= inner.length) {
      for (const byte of Buffer.from(ch, "utf8")) bytes.push(byte);
      continue;
    }
    const next = inner[++i];
    if (next === "n") bytes.push(0x0a);
    else if (next === "t") bytes.push(0x09);
    else if (next === "r") bytes.push(0x0d);
    else if (next === "\\" || next === '"') bytes.push(next.charCodeAt(0));
    else if (next !== undefined && /[0-7]/.test(next) && i + 2 < inner.length && /[0-7]{2}/.test(inner.slice(i + 1, i + 3))) {
      const oct = next + inner.slice(i + 1, i + 3);
      i += 2;
      bytes.push(parseInt(oct, 8));
    } else if (next !== undefined) {
      for (const byte of Buffer.from(next, "utf8")) bytes.push(byte);
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

function stripDiffPrefix(rawPath: string, side: "a" | "b"): string {
  const withoutTs = rawPath.split("\t")[0] ?? rawPath;
  const unquoted = unquoteGitPath(withoutTs);
  if (unquoted === "/dev/null") return "/dev/null";
  const prefix = `${side}/`;
  return unquoted.startsWith(prefix) ? unquoted.slice(prefix.length) : unquoted;
}

function readHeaderToken(input: string, start: number): { value: string; next: number } {
  let i = start;
  while (i < input.length && input[i] === " ") i++;
  if (input[i] === '"') {
    let end = i + 1;
    while (end < input.length) {
      if (input[end] === "\\") {
        end += 2;
        continue;
      }
      if (input[end] === '"') {
        end++;
        break;
      }
      end++;
    }
    return { value: input.slice(i, end), next: end };
  }
  const space = input.indexOf(" ", i);
  if (space === -1) return { value: input.slice(i), next: input.length };
  return { value: input.slice(i, space), next: space };
}

function parseGitDiffHeader(line: string): { oldPath: string; newPath: string; isNullLeft: boolean } {
  const rest = line.slice("diff --git ".length);
  if (!rest.startsWith('"')) {
    const mid = rest.indexOf(" b/");
    if (mid !== -1) {
      const rawLeft = rest.slice(0, mid);
      const rawRight = rest.slice(mid + 1);
      const leftClean = unquoteGitPath(rawLeft);
      const isNullLeft = leftClean === "/dev/null" || leftClean === "a/dev/null";
      return {
        oldPath: isNullLeft ? "/dev/null" : stripDiffPrefix(rawLeft, "a"),
        newPath: stripDiffPrefix(rawRight, "b"),
        isNullLeft,
      };
    }
  }
  const first = readHeaderToken(rest, 0);
  const second = readHeaderToken(rest, first.next);
  const leftClean = unquoteGitPath(first.value);
  const isNullLeft = leftClean === "/dev/null" || leftClean === "a/dev/null";
  return {
    oldPath: isNullLeft ? "/dev/null" : stripDiffPrefix(first.value, "a"),
    newPath: stripDiffPrefix(second.value, "b"),
    isNullLeft,
  };
}

function tokenize(text: string): string[] {
  return text.match(TOKEN_RE) ?? [];
}

function mergeSpans(raw: DiffSpan[]): DiffSpan[] {
  const out: DiffSpan[] = [];
  for (const span of raw) {
    if (!span.text) continue;
    const prev = out[out.length - 1];
    if (prev && prev.changed === span.changed) {
      prev.text += span.text;
    } else {
      out.push({ text: span.text, changed: span.changed });
    }
  }
  return out;
}

function computeTokenChangedFlags(oldTokens: string[], newTokens: string[]): { oldChanged: boolean[]; newChanged: boolean[] } {
  const n = oldTokens.length;
  const m = newTokens.length;
  if (n * m > MAX_LCS_CELLS) {
    return {
      oldChanged: new Array<boolean>(n).fill(true),
      newChanged: new Array<boolean>(m).fill(true),
    };
  }
  const width = m + 1;
  const dp = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    const rowOffset = i * width;
    const nextRowOffset = (i + 1) * width;
    for (let j = m - 1; j >= 0; j--) {
      if (oldTokens[i] === newTokens[j]) {
        dp[rowOffset + j] = (dp[nextRowOffset + j + 1] ?? 0) + 1;
      } else {
        const down = dp[nextRowOffset + j] ?? 0;
        const right = dp[rowOffset + j + 1] ?? 0;
        dp[rowOffset + j] = down >= right ? down : right;
      }
    }
  }
  const oldChanged = new Array<boolean>(n).fill(true);
  const newChanged = new Array<boolean>(m).fill(true);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (oldTokens[i] === newTokens[j]) {
      oldChanged[i] = false;
      newChanged[j] = false;
      i++;
      j++;
    } else if ((dp[(i + 1) * width + j] ?? 0) >= (dp[i * width + j + 1] ?? 0)) {
      i++;
    } else {
      j++;
    }
  }
  return { oldChanged, newChanged };
}

export function computeIntralineSpans(oldText: string, newText: string): { oldSpans: DiffSpan[]; newSpans: DiffSpan[] } | null {
  if (!oldText && !newText) return null;
  if (oldText === newText) return null;
  if (oldText.length > LAYOUT.maxInlineDiffChars || newText.length > LAYOUT.maxInlineDiffChars) return null;
  if (!oldText || !newText) return null;

  const oldTokens = tokenize(oldText);
  const newTokens = tokenize(newText);

  let prefix = 0;
  const minLen = Math.min(oldTokens.length, newTokens.length);
  while (prefix < minLen && oldTokens[prefix] === newTokens[prefix]) prefix++;

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    oldTokens[oldTokens.length - 1 - suffix] === newTokens[newTokens.length - 1 - suffix]
  ) {
    suffix++;
  }

  const midOld = oldTokens.slice(prefix, oldTokens.length - suffix);
  const midNew = newTokens.slice(prefix, newTokens.length - suffix);
  const { oldChanged, newChanged } = computeTokenChangedFlags(midOld, midNew);

  const oldSpans: DiffSpan[] = [];
  const newSpans: DiffSpan[] = [];

  const prefixText = oldTokens.slice(0, prefix).join("");
  if (prefixText) {
    oldSpans.push({ text: prefixText, changed: false });
    newSpans.push({ text: prefixText, changed: false });
  }
  for (let i = 0; i < midOld.length; i++) {
    oldSpans.push({ text: midOld[i] ?? "", changed: oldChanged[i] ?? true });
  }
  for (let j = 0; j < midNew.length; j++) {
    newSpans.push({ text: midNew[j] ?? "", changed: newChanged[j] ?? true });
  }
  const suffixText = suffix > 0 ? oldTokens.slice(oldTokens.length - suffix).join("") : "";
  if (suffixText) {
    oldSpans.push({ text: suffixText, changed: false });
    newSpans.push({ text: suffixText, changed: false });
  }

  return {
    oldSpans: mergeSpans(oldSpans),
    newSpans: mergeSpans(newSpans),
  };
}

function applyIntralineSpans(lines: DiffLine[]): void {
  let i = 0;
  while (i < lines.length) {
    const startLine = lines[i];
    if (!startLine || startLine.kind !== "del") {
      i++;
      continue;
    }
    const dels: DiffLine[] = [];
    while (i < lines.length) {
      const candidate = lines[i];
      if (!candidate || candidate.kind !== "del") break;
      dels.push(candidate);
      i++;
    }
    let j = i;
    while (j < lines.length && lines[j]?.kind === "meta") j++;
    const adds: DiffLine[] = [];
    while (j < lines.length) {
      const candidate = lines[j];
      if (!candidate || candidate.kind !== "add") break;
      adds.push(candidate);
      j++;
    }
    const pairCount = Math.min(dels.length, adds.length);
    for (let k = 0; k < pairCount; k++) {
      const delLine = dels[k];
      const addLine = adds[k];
      if (!delLine || !addLine) continue;
      const result = computeIntralineSpans(delLine.text, addLine.text);
      if (result) {
        delLine.spans = result.oldSpans;
        addLine.spans = result.newSpans;
      }
    }
    i = j;
  }
}

export function parseUnifiedDiff(
  patch: string,
  maxLines: number = LAYOUT.maxPatchLines,
): { files: DiffFile[]; stats: DiffStats; truncated: boolean } {
  if (!patch || !patch.trim()) {
    return { files: [], stats: { files: 0, additions: 0, deletions: 0 }, truncated: false };
  }

  const normalized = patch.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const allLines = normalized.split("\n");
  if (allLines.length > 0 && allLines[allLines.length - 1] === "") {
    allLines.pop();
  }

  let truncated = false;
  let limit = allLines.length;
  if (limit > maxLines) {
    limit = Math.max(0, maxLines);
    truncated = true;
  }

  const files: DiffFile[] = [];
  const cursor: { file: DiffFile | null; hunk: DiffHunk | null } = { file: null, hunk: null };
  let oldLine = 0;
  let newLine = 0;
  let oldRemaining = 0;
  let newRemaining = 0;

  const finishHunk = () => {
    if (!cursor.hunk) return;
    applyIntralineSpans(cursor.hunk.lines);
    cursor.hunk = null;
  };

  const finishFile = () => {
    finishHunk();
    if (!cursor.file) return;
    files.push(cursor.file);
    cursor.file = null;
  };

  const startFile = (path: string, status: DiffFileStatus = "modified", oldPath?: string): DiffFile => {
    finishFile();
    const file: DiffFile = {
      path,
      ...(oldPath && oldPath !== path ? { oldPath } : {}),
      status,
      binary: false,
      additions: 0,
      deletions: 0,
      hunks: [],
    };
    cursor.file = file;
    oldRemaining = 0;
    newRemaining = 0;
    return file;
  };

  for (let i = 0; i < limit; i++) {
    const line = allLines[i];
    if (line === undefined) continue;
    const inActiveHunk = cursor.hunk !== null && (oldRemaining > 0 || newRemaining > 0);

    if (line.startsWith("diff --git ")) {
      const header = parseGitDiffHeader(line);
      const isNullLeft = header.isNullLeft;
      const initialStatus: DiffFileStatus = isNullLeft ? "untracked" : "modified";
      const filePath = header.newPath === "/dev/null" ? header.oldPath : header.newPath;
      const oldPath = !isNullLeft && header.oldPath !== header.newPath ? header.oldPath : undefined;
      startFile(filePath, initialStatus, oldPath);
      continue;
    }

    if (inActiveHunk && cursor.hunk) {
      if (line.startsWith("+")) {
        cursor.hunk.lines.push({ kind: "add", oldLine: null, newLine: newLine++, text: line.slice(1) });
        if (newRemaining > 0) newRemaining--;
        if (cursor.file) cursor.file.additions++;
        continue;
      }
      if (line.startsWith("-")) {
        cursor.hunk.lines.push({ kind: "del", oldLine: oldLine++, newLine: null, text: line.slice(1) });
        if (oldRemaining > 0) oldRemaining--;
        if (cursor.file) cursor.file.deletions++;
        continue;
      }
      if (line.startsWith(" ")) {
        cursor.hunk.lines.push({ kind: "context", oldLine: oldLine++, newLine: newLine++, text: line.slice(1) });
        if (oldRemaining > 0) oldRemaining--;
        if (newRemaining > 0) newRemaining--;
        continue;
      }
      if (line.startsWith("\\")) {
        cursor.hunk.lines.push({ kind: "meta", oldLine: null, newLine: null, text: line });
        continue;
      }
      if (line === "") {
        cursor.hunk.lines.push({ kind: "context", oldLine: oldLine++, newLine: newLine++, text: "" });
        if (oldRemaining > 0) oldRemaining--;
        if (newRemaining > 0) newRemaining--;
        continue;
      }
    }

    const hunkMatch = HUNK_HEADER_RE.exec(line);
    if (hunkMatch) {
      finishHunk();
      const targetFile = cursor.file ?? startFile("unknown");
      const oldStart = Number(hunkMatch[1]);
      const oldCount = hunkMatch[2] === undefined ? 1 : Number(hunkMatch[2]);
      const newStart = Number(hunkMatch[3]);
      const newCount = hunkMatch[4] === undefined ? 1 : Number(hunkMatch[4]);
      oldLine = oldStart;
      newLine = newStart;
      oldRemaining = oldCount;
      newRemaining = newCount;
      const hunk: DiffHunk = { header: line, oldStart, oldCount, newStart, newCount, lines: [] };
      cursor.hunk = hunk;
      targetFile.hunks.push(hunk);
      continue;
    }

    if (cursor.hunk && line.startsWith("\\")) {
      cursor.hunk.lines.push({ kind: "meta", oldLine: null, newLine: null, text: line });
      continue;
    }

    if (line.startsWith("new file mode ")) {
      if (cursor.file && cursor.file.status !== "untracked") cursor.file.status = "added";
      continue;
    }
    if (line.startsWith("deleted file mode ")) {
      if (cursor.file) cursor.file.status = "deleted";
      continue;
    }
    if (line.startsWith("rename from ")) {
      if (cursor.file) {
        cursor.file.status = "renamed";
        cursor.file.oldPath = unquoteGitPath(line.slice("rename from ".length));
      }
      continue;
    }
    if (line.startsWith("rename to ")) {
      if (cursor.file) {
        cursor.file.status = "renamed";
        cursor.file.path = unquoteGitPath(line.slice("rename to ".length));
      }
      continue;
    }
    if (line.startsWith("Binary files ") && line.endsWith(" differ")) {
      if (cursor.file) {
        cursor.file.binary = true;
        if (cursor.file.status === "modified") cursor.file.status = "binary";
      }
      continue;
    }
    if (line === "GIT binary patch") {
      if (cursor.file) {
        cursor.file.binary = true;
        if (cursor.file.status === "modified") cursor.file.status = "binary";
      }
      continue;
    }
    if (line.startsWith("--- ")) {
      const parsed = stripDiffPrefix(line.slice(4), "a");
      if (!cursor.file || cursor.hunk) {
        startFile(parsed === "/dev/null" ? "unknown" : parsed, parsed === "/dev/null" ? "added" : "modified");
      } else if (parsed === "/dev/null") {
        if (cursor.file.status !== "untracked") cursor.file.status = "added";
      } else if (cursor.file.status === "renamed" || cursor.file.oldPath) {
        cursor.file.oldPath = parsed;
      } else if (cursor.file.path === "unknown") {
        cursor.file.path = parsed;
      }
      continue;
    }
    if (line.startsWith("+++ ")) {
      const parsed = stripDiffPrefix(line.slice(4), "b");
      if (cursor.file && !cursor.hunk) {
        if (parsed === "/dev/null") {
          cursor.file.status = "deleted";
        } else {
          cursor.file.path = parsed;
        }
      }
      continue;
    }
  }

  finishFile();

  let additions = 0;
  let deletions = 0;
  for (const file of files) {
    additions += file.additions;
    deletions += file.deletions;
  }

  return {
    files,
    stats: { files: files.length, additions, deletions },
    truncated,
  };
}

export function buildSplitRows(file: DiffFile): DiffSplitRow[] {
  const rows: DiffSplitRow[] = [];
  for (const hunk of file.hunks) {
    rows.push({ left: null, right: null, hunkHeader: hunk.header });
    const lines = hunk.lines;
    let i = 0;
    let prevKind: DiffLine["kind"] | null = null;
    while (i < lines.length) {
      const line = lines[i];
      if (!line) {
        i++;
        continue;
      }
      if (line.kind === "context") {
        rows.push({ left: line, right: line });
        prevKind = "context";
        i++;
        continue;
      }
      if (line.kind === "meta") {
        rows.push({
          left: prevKind === "add" ? null : line,
          right: prevKind === "del" ? null : line,
        });
        i++;
        continue;
      }
      if (line.kind === "del") {
        const dels: DiffLine[] = [];
        while (i < lines.length) {
          const candidate = lines[i];
          if (!candidate || candidate.kind !== "del") break;
          dels.push(candidate);
          i++;
        }
        let leftMeta: DiffLine | null = null;
        if (i < lines.length && lines[i]?.kind === "meta") {
          leftMeta = lines[i] ?? null;
          i++;
        }
        const adds: DiffLine[] = [];
        while (i < lines.length) {
          const candidate = lines[i];
          if (!candidate || candidate.kind !== "add") break;
          adds.push(candidate);
          i++;
        }
        let rightMeta: DiffLine | null = null;
        if (adds.length > 0 && i < lines.length && lines[i]?.kind === "meta") {
          rightMeta = lines[i] ?? null;
          i++;
        }
        const rowCount = Math.max(dels.length, adds.length);
        for (let k = 0; k < rowCount; k++) {
          rows.push({
            left: dels[k] ?? null,
            right: adds[k] ?? null,
          });
        }
        if (leftMeta || rightMeta) {
          rows.push({ left: leftMeta, right: rightMeta });
        }
        prevKind = adds.length > 0 ? "add" : "del";
        continue;
      }
      if (line.kind === "add") {
        rows.push({ left: null, right: line });
        prevKind = "add";
        i++;
      }
    }
  }
  return rows;
}

export function buildUnifiedRows(file: DiffFile): Array<{ line: DiffLine | null; hunkHeader?: string }> {
  const rows: Array<{ line: DiffLine | null; hunkHeader?: string }> = [];
  for (const hunk of file.hunks) {
    rows.push({ line: null, hunkHeader: hunk.header });
    for (const line of hunk.lines) {
      rows.push({ line });
    }
  }
  return rows;
}
