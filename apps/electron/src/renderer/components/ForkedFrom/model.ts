import { FORKED_FROM_LABELS as L } from "./labels";

export interface ForkOrigin {
  /** The original chat's title; null when that chat is not listed. */
  title: string | null;
}

export const forkText = ({ title }: ForkOrigin): string => (title ? L.full(title) : L.fullUnknown);
