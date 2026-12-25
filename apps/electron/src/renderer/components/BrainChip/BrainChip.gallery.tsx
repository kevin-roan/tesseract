import { defineGalleryEntry } from "../../app/define";
import { GalleryColumn } from "../../gallery/group-0";
import { BrainChip } from "./BrainChip";
import { BRAIN_CHIP_SAMPLES as S } from "./gallery-samples";

const noop = () => undefined;

export default defineGalleryEntry({
  id: "brain-chip",
  title: "BrainChip",
  group: "Indicators",
  render: () => (
    <GalleryColumn>
      <BrainChip title={S.title} />
      <BrainChip title={S.long} onOpen={noop} />
      <BrainChip title={S.title} onOpen={noop} onRemove={noop} />
      <BrainChip title={S.title} problem={S.problem} onRemove={noop} />
    </GalleryColumn>
  ),
});
