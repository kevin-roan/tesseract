import type { CSSProperties } from "react";

export const GALLERY_SIZES = [14, 16, 24, 48] as const;
export const GALLERY_ACCENT = "#7c5cff";
export const GALLERY_STYLE: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(5, 56px)", placeItems: "center", gap: 16 };
