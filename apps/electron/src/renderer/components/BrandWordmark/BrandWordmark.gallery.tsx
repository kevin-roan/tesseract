import { defineGalleryEntry } from "../../app/define";
import { BrandWordmark } from "./BrandWordmark";
import { WORDMARK_SAMPLE } from "./gallery-samples";

export default defineGalleryEntry({
  id: "brand-wordmark",
  title: "BrandWordmark",
  group: "Indicators",
  render: () => <BrandWordmark name={WORDMARK_SAMPLE} />,
});
