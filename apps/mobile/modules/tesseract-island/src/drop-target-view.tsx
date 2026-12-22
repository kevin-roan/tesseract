import type { ReactNode } from "react";
import { View, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from "react-native";
import { requireNativeView, requireOptionalNativeModule } from "expo";

import type { SharedItem } from "./types";

type DropEvents = {
  onDropActive?: (event: NativeSyntheticEvent<{ active: boolean }>) => void;
  onDropItems?: (event: NativeSyntheticEvent<{ items: SharedItem[] }>) => void;
};

type NativeProps = DropEvents & { enabled?: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode };

export type DropTargetViewProps = {
  enabled?: boolean;
  /** A drag from any app hovers over the view (`true`) or left it (`false`). */
  onActiveChange?: (active: boolean) => void;
  /** Dropped images, files, text and links, already copied into the app's cache. */
  onDrop: (items: SharedItem[]) => void;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/** Builds from before the floating chat have the module but not the view. */
const hasView = typeof requireOptionalNativeModule<{ completeAction?: unknown }>("TesseractIsland")?.completeAction === "function";
const NativeDropTarget = hasView ? requireNativeView<NativeProps>("TesseractIsland") : null;

/** Takes system drag and drop; a plain view where the native module is missing. */
export default function DropTargetView({ enabled = true, onActiveChange, onDrop, style, children }: DropTargetViewProps) {
  if (!NativeDropTarget) return <View style={style}>{children}</View>;
  return (
    <NativeDropTarget
      enabled={enabled}
      onDropActive={({ nativeEvent }) => onActiveChange?.(nativeEvent.active)}
      onDropItems={({ nativeEvent }) => onDrop(nativeEvent.items)}
      style={style}
    >
      {children}
    </NativeDropTarget>
  );
}
