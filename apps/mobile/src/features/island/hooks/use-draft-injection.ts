import { useEffect, type Dispatch, type SetStateAction } from "react";

import type { AttachSource, PickedFile } from "@/features/attachments/types";
import { useTakesDrafts } from "@/features/floating-chat/hooks/use-floating-host";
import { useScreenFocused } from "@/hooks/use-screen-focused";

import { useIslandStore } from "../store/island-store";
import { mergeDraftText } from "../utils/shared";

type DraftInjectionTarget = {
  setText: Dispatch<SetStateAction<string>>;
  add: (files: PickedFile[], source: AttachSource) => void;
};

/** Pulls the island's pending draft into the composer that is on screen, once. */
export function useDraftInjection({ setText, add }: DraftInjectionTarget): void {
  const focused = useScreenFocused();
  const takes = useTakesDrafts();
  const pending = useIslandStore((state) => state.pendingDraft);
  const takePendingDraft = useIslandStore((state) => state.takePendingDraft);

  useEffect(() => {
    if (!focused || !takes || !pending) return;
    const draft = takePendingDraft();
    if (!draft) return;
    if (draft.text) setText((current) => mergeDraftText(current, draft.text));
    if (draft.files.length > 0) add(draft.files, draft.source);
  }, [focused, takes, pending, takePendingDraft, setText, add]);
}
