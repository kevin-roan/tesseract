import { defineGalleryEntry } from "../../app/define";
import { GalleryColumn } from "../../gallery/group-0";
import { ForkedFrom } from "./ForkedFrom";
import { FORK_SAMPLES } from "./gallery-samples";

export default defineGalleryEntry({
  id: "forked-from",
  title: "ForkedFrom",
  group: "Indicators",
  render: () => (
    <GalleryColumn>
      <ForkedFrom fork={FORK_SAMPLES.known} />
      <ForkedFrom fork={FORK_SAMPLES.known} onOpen={() => undefined} />
      <ForkedFrom fork={FORK_SAMPLES.unknown} />
    </GalleryColumn>
  ),
});
