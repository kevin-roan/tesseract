import { useState } from "react";
import type { DesktopPageState } from "@tesseract/protocol";

import { DEFAULT_ASPECT } from "../utils/constants";
import { pictureAspect } from "../utils/session";

/** The picture's shape; the last known one while the session reconnects. */
export function usePictureAspect(state: Pick<DesktopPageState, "width" | "height"> | null, initial = DEFAULT_ASPECT): number {
  const [aspect, setAspect] = useState(initial);
  const reported = pictureAspect(state);
  if (reported !== null && reported !== aspect) setAspect(reported);
  return reported ?? aspect;
}
