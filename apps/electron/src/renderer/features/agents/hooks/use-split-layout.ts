import { BREAKPOINTS } from "../constants";
import { useElementWidth } from "./use-element-width";

export function useSplitLayout() {
  const [ref, pageWidth] = useElementWidth<HTMLDivElement>();
  return { ref, compact: !!pageWidth && pageWidth <= BREAKPOINTS.compact };
}
