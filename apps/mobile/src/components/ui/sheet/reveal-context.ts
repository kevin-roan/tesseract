import { createContext, type RefObject } from "react";
import type { View } from "react-native";

/** Scrolls a focused field into view above the keyboard; a no-op outside a sheet. */
export const SheetRevealContext = createContext<((target: RefObject<View | null>) => void) | null>(null);
