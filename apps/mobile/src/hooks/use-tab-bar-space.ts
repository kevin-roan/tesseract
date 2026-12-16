import { createContext, useContext } from "react";

/** Height of the tab bar laid out below the screen, safe area included; 0 outside the tabs. */
export const TabBarSpaceContext = createContext(0);

export const useTabBarSpace = (): number => useContext(TabBarSpaceContext);
