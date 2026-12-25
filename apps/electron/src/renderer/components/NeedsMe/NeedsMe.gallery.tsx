import { defineGalleryEntry } from "../../app/define";
import { GalleryColumn } from "../../gallery/group-0";
import { NeedsMeBadge } from "./NeedsMeBadge";
import { NeedsMeChip } from "./NeedsMeChip";

export default defineGalleryEntry({
  id: "needs-me",
  title: "NeedsMe",
  group: "Indicators",
  render: () => (
    <GalleryColumn>
      <NeedsMeChip typing toggle={{ active: false, onToggle: () => undefined }} />
      <NeedsMeChip typing toggle={{ active: true, onToggle: () => undefined }} />
      <NeedsMeBadge />
    </GalleryColumn>
  ),
});
