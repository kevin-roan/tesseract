import { CheckCircleIcon, CircleIcon, XCircleIcon, type Icon } from "phosphor-react-native";

import type { ThemeColor } from "@/theme";

import type { ConversationState } from "./conversations";

/** A null icon is the spinning ring. */
export const CONVERSATION_STATUS_ICONS: Record<ConversationState, { icon: Icon | null; color: ThemeColor }> = {
  running: { icon: null, color: "info" },
  succeeded: { icon: CheckCircleIcon, color: "success" },
  failed: { icon: XCircleIcon, color: "danger" },
  cancelled: { icon: CircleIcon, color: "textTertiary" },
  idle: { icon: CircleIcon, color: "textTertiary" },
};

export const RUNNING_RING = { strokeRatio: 0.125, insetRatio: 0.08, arcFraction: 0.3, trackOpacity: 0.15 } as const;

export function ringGeometry(size: number) {
  const stroke = size * RUNNING_RING.strokeRatio;
  const radius = (size - stroke) / 2 - size * RUNNING_RING.insetRatio;
  const circumference = 2 * Math.PI * radius;
  return {
    center: size / 2,
    radius,
    stroke,
    dash: circumference * RUNNING_RING.arcFraction,
    gap: circumference * (1 - RUNNING_RING.arcFraction),
  };
}
