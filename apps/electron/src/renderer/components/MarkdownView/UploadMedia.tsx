import { useApiQuery, ipcFetch } from "../../app/data";
import { isFixtureMode } from "../../app/runtime";
import { fixtureFetch } from "../../fixtures/fetch";
import { MARKDOWN_LABELS } from "./labels";
import styles from "./MarkdownView.module.css";

interface LoadedMedia {
  url: string;
  type: string;
}

const loaded = new Map<string, LoadedMedia>();

export interface UploadMediaProps {
  uploadId: string;
  alt: string;
}

/** Image or video stored as a controller upload, fetched through the authenticated client. */
export function UploadMedia({ uploadId, alt }: UploadMediaProps) {
  const query = useApiQuery(
    ["markdown", "upload", uploadId],
    async (client, signal): Promise<LoadedMedia> => {
      const cached = loaded.get(uploadId);
      if (cached) return cached;
      const url = await client.uploadContentUrl(uploadId, { signal });
      const response = await (isFixtureMode() ? fixtureFetch : ipcFetch)(url, { method: "GET", headers: {}, signal });
      if (!response.ok) throw new Error(response.statusText);
      const type = response.headers.get("content-type") ?? "";
      const media = { type, url: URL.createObjectURL(new Blob([await response.arrayBuffer()], { type })) };
      loaded.set(uploadId, media);
      return media;
    },
    { staleTime: Infinity, retry: false },
  );
  if (query.isError) return <span className={styles.mediaMissing}>{MARKDOWN_LABELS.mediaUnavailable}</span>;
  if (!query.data) return <span className={styles.mediaMissing}>{MARKDOWN_LABELS.mediaLoading}</span>;
  return query.data.type.startsWith("video/") ? (
    <video className={styles.media} src={query.data.url} controls preload="metadata" aria-label={alt} />
  ) : (
    <img className={styles.media} src={query.data.url} alt={alt} />
  );
}
