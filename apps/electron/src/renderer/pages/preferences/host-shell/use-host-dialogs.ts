import { useState } from "react";

export type HostDialog = "rotate" | "pair" | null;

export function useHostDialogs() {
  const [dialog, setDialog] = useState<HostDialog>(null);
  return {
    dialog,
    openRotate: () => setDialog("rotate"),
    openPair: () => setDialog("pair"),
    close: () => setDialog(null),
  };
}
