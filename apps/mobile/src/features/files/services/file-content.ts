export type FileStart = { content: string; truncated: boolean };

/** Reads at most `maxBytes` from the start of a download URL. */
export async function fetchFileStart(url: string, maxBytes: number, signal?: AbortSignal): Promise<FileStart> {
  const response = await fetch(url, { headers: { Range: `bytes=0-${maxBytes - 1}` }, signal });
  if (response.status === 416) return { content: "", truncated: false };
  if (!response.ok) throw new Error(`The file couldn't be read (HTTP ${response.status}).`);
  const size = Number(response.headers.get("Content-Range")?.split("/")[1] ?? 0);
  return { content: await response.text(), truncated: size > maxBytes };
}
