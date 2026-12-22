import { useState } from "react";
import { CODE_FONTS, DEFAULT_CODE_FONT, DEFAULT_INTERFACE_FONT, INTERFACE_FONTS, type CodeFontId, type InterfaceFontId } from "../../../shared/fonts";
import { defineGalleryEntry } from "../../app/define";
import { FontPicker } from "./FontPicker";
import { FONT_GALLERY_SAMPLES } from "./gallery-samples";

function InterfaceFontGallery() {
  const [font, setFont] = useState<InterfaceFontId>(DEFAULT_INTERFACE_FONT);
  return <FontPicker fonts={INTERFACE_FONTS} value={font} onSelect={setFont} {...FONT_GALLERY_SAMPLES.interface} />;
}

function CodeFontGallery() {
  const [font, setFont] = useState<CodeFontId>(DEFAULT_CODE_FONT);
  return <FontPicker fonts={CODE_FONTS} value={font} onSelect={setFont} {...FONT_GALLERY_SAMPLES.code} />;
}

export default defineGalleryEntry({
  id: "font-picker",
  title: "FontPicker",
  group: "Form controls",
  render: () => (
    <>
      <InterfaceFontGallery />
      <CodeFontGallery />
    </>
  ),
});
