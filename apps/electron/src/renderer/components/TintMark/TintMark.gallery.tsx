import { defineGalleryEntry } from "../../app/define";
import { GalleryRow } from "../../gallery/group-0";
import { GALLERY_MARKS } from "./gallery-samples";
import { TintMark } from "./TintMark";

export default defineGalleryEntry({
  id: "tint-mark",
  title: "TintMark",
  group: "Indicators",
  render: () => (
    <GalleryRow>
      {GALLERY_MARKS.map((mark) => (
        <TintMark key={mark.logo ?? mark.icon} {...mark} />
      ))}
    </GalleryRow>
  ),
});
