import { LIMITS } from "@tesseract/protocol";

export const MAX_UPLOAD_BYTES = LIMITS.maxUploadBytes;
export const MAX_ATTACHMENTS = LIMITS.maxRunAttachments;
export const IMAGE_QUALITY = 0.8;
export const FALLBACK_MIME_TYPE = "application/octet-stream";
export const IMAGE_MIME_TYPE = "image/jpeg";
export const PNG_MIME_TYPE = "image/png";

export const DROP_COPY = { hint: "Drop to attach" } as const;
