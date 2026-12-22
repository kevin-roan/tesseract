import type { RefObject } from "react";
import { StatusBadge } from "../../components/StatusBadge";
import { useVimStatus } from "./hooks/use-vim-status";

export interface VimBadgeProps {
  fieldRef: RefObject<Element | null>;
}

export function VimBadge({ fieldRef }: VimBadgeProps) {
  const status = useVimStatus(fieldRef);
  return status === null ? null : <StatusBadge label={status} />;
}
