import { HOST_TAILNET_AVATAR } from "./constants";

export type AvatarFetch = (url: string, init: { signal: AbortSignal }) => Promise<Response>;

/** Loads a profile photo as a `data:` URL; null unless it is a small enough image served over https. */
export async function loadAvatar(url: string | undefined, fetchImage: AvatarFetch): Promise<string | null> {
  if (!url || !URL.canParse(url) || new URL(url).protocol !== HOST_TAILNET_AVATAR.protocol) return null;
  try {
    const response = await fetchImage(url, { signal: AbortSignal.timeout(HOST_TAILNET_AVATAR.timeoutMs) });
    const type = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!response.ok || !type.startsWith(HOST_TAILNET_AVATAR.mimePrefix)) return null;
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length === 0 || body.length > HOST_TAILNET_AVATAR.maxBytes) return null;
    return `data:${type};base64,${body.toString("base64")}`;
  } catch {
    return null;
  }
}
