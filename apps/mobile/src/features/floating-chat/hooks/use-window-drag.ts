import { createContext, useContext } from "react";
import type { GestureType } from "react-native-gesture-handler";

/** Moves the in-app window by its header; `null` where the system moves the window. */
export const WindowDragContext = createContext<GestureType | null>(null);

export const useWindowDrag = (): GestureType | null => useContext(WindowDragContext);
