export const INTERFACE_FONT_IDS = ["google-sans-flex", "inter", "system"] as const;
export type InterfaceFontId = (typeof INTERFACE_FONT_IDS)[number];

export const CODE_FONT_IDS = ["geist-mono", "google-sans-code", "jetbrains-mono", "fira-code", "system"] as const;
export type CodeFontId = (typeof CODE_FONT_IDS)[number];

export interface FontFace<T extends string = string> {
  id: T;
  name: string;
  /** Bundled family to load before measuring text; null for whatever the desktop provides. */
  family: string | null;
  stack: string;
  /** Stack for headings, when the family has a separate display cut. */
  displayStack?: string;
}

const SANS_FALLBACK = "system-ui, sans-serif";
const MONO_FALLBACK = '"Adwaita Mono", "Source Code Pro", "DejaVu Sans Mono", monospace';

const INTERFACE_FACES: Record<InterfaceFontId, FontFace<InterfaceFontId>> = {
  "google-sans-flex": { id: "google-sans-flex", name: "Google Sans Flex", family: "Google Sans Flex", stack: `"Google Sans Flex", ${SANS_FALLBACK}` },
  inter: { id: "inter", name: "Inter", family: "Inter", stack: `Inter, ${SANS_FALLBACK}`, displayStack: `"Inter Display", Inter, ${SANS_FALLBACK}` },
  system: { id: "system", name: "System", family: null, stack: SANS_FALLBACK },
};

export const INTERFACE_FONTS: readonly FontFace<InterfaceFontId>[] = INTERFACE_FONT_IDS.map((id) => INTERFACE_FACES[id]);

const CODE_FACES: Record<CodeFontId, FontFace<CodeFontId>> = {
  "geist-mono": { id: "geist-mono", name: "Geist Mono", family: "Geist Mono", stack: `"Geist Mono", ${MONO_FALLBACK}` },
  "google-sans-code": { id: "google-sans-code", name: "Google Sans Code", family: "Google Sans Code", stack: `"Google Sans Code", ${MONO_FALLBACK}` },
  "jetbrains-mono": { id: "jetbrains-mono", name: "JetBrains Mono", family: "JetBrains Mono", stack: `"JetBrains Mono", ${MONO_FALLBACK}` },
  "fira-code": { id: "fira-code", name: "Fira Code", family: "Fira Code", stack: `"Fira Code", ${MONO_FALLBACK}` },
  system: { id: "system", name: "System", family: null, stack: "ui-monospace, monospace" },
};

export const CODE_FONTS: readonly FontFace<CodeFontId>[] = CODE_FONT_IDS.map((id) => CODE_FACES[id]);

export const DEFAULT_INTERFACE_FONT: InterfaceFontId = "google-sans-flex";
export const DEFAULT_CODE_FONT: CodeFontId = "geist-mono";

export function resolveInterfaceFontId(value: unknown): InterfaceFontId {
  return INTERFACE_FONT_IDS.find((id) => id === value) ?? DEFAULT_INTERFACE_FONT;
}

export function resolveCodeFontId(value: unknown): CodeFontId {
  return CODE_FONT_IDS.find((id) => id === value) ?? DEFAULT_CODE_FONT;
}

export function interfaceFont(id: InterfaceFontId): FontFace<InterfaceFontId> {
  return INTERFACE_FACES[id];
}

export function codeFont(id: CodeFontId): FontFace<CodeFontId> {
  return CODE_FACES[id];
}

export function fontTokens(interfaceId: InterfaceFontId, codeId: CodeFontId): Record<string, string> {
  const sans = interfaceFont(interfaceId);
  return {
    "--to-font-sans": sans.stack,
    "--to-font-display": sans.displayStack ?? sans.stack,
    "--to-font-mono": codeFont(codeId).stack,
  };
}
