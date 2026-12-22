import { useState } from "react";
import type { DesktopPageState } from "@tesseract/protocol";

import { DEFAULT_ASPECT } from "../utils/constants";
import { pictureAspect } from "../utils/session";

/** The picture's shape; the last known one while the session reconnects. */
export function usePictureAspect(state: DesktopPageState | null): number {
  const [aspect, setAspect] = useState(DEFAULT_ASPECT);
  const reported = pictureAspect(state);
  if (reported !== null && reported !== aspect) setAspect(reported);
  return reported ?? aspect;
}
