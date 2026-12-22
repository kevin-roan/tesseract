import { useWindowDimensions } from "react-native";
import { useDerivedValue } from "react-native-reanimated";

import { useKeyboardTop } from "@/features/floating-chat/hooks/use-keyboard-top";
import { useIslandMorph } from "@/features/island/hooks/use-island-morph";

import { keyboardLimit } from "../utils/frame";
import { useBubbleDrag } from "./use-bubble-drag";
import { useScreenFrame } from "./use-screen-frame";

/** Where the window and the bubble it minimizes into sit, and the morph between them. */
export function useFloatingLayout(open: boolean, concealed: boolean, aspect: number) {
  const { height } = useWindowDimensions();
  const keyboardTop = useKeyboardTop(true);
  const limit = useDerivedValue(() => keyboardLimit(keyboardTop.get(), height), [height]);
  const bubble = useBubbleDrag(!open && !concealed, limit);
  const morph = useIslandMorph(open, bubble.x, bubble.y, bubble.lift);
  const frame = useScreenFrame(open && !concealed, aspect, { progress: morph.progress, x: bubble.x, y: bubble.y }, limit);

  return { window: frame, bubble: { gesture: bubble.pan, style: morph.button } };
}
