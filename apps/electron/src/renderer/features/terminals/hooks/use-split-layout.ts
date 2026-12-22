import { useEffect, useRef } from "react";
import { isCollapsed, sidebarWidth } from "../model";
import { useTerminalsScope } from "../scope";
import { useElementSize } from "./use-element-size";

export function useSplitLayout(zoomed = false) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const width = size && size.width > 0 ? size.width : null;
  const collapsed = isCollapsed(width);
  const { ui } = useTerminalsScope();
  const drawerOpen = ui((state) => state.drawerOpen);
  const setDrawerOpen = ui((state) => state.setDrawerOpen);
  const sidebarHidden = ui((state) => state.sidebarHidden);
  const setSidebarHidden = ui((state) => state.setSidebarHidden);

  const previous = useRef(collapsed);
  useEffect(() => {
    if (previous.current === collapsed) return;
    previous.current = collapsed;
    if (!collapsed) setDrawerOpen(false);
  }, [collapsed, setDrawerOpen]);

  return {
    ref,
    measured: size !== null,
    collapsed,
    /** The sidebar sits beside the terminal: wide enough and not hidden by the user or a zoomed terminal. */
    docked: !collapsed && !sidebarHidden && !zoomed,
    sidebarWidth: sidebarWidth(width),
    drawerOpen: collapsed && drawerOpen,
    closeDrawer: () => setDrawerOpen(false),
    showSidebar: () => (collapsed ? setDrawerOpen(true) : setSidebarHidden(false)),
    hideSidebar: () => setSidebarHidden(true),
  };
}
