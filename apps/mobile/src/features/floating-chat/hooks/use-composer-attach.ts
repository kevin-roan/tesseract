import { useEffect } from "react";

import type { PickerSource } from "@/features/attachments/types";
import type { ChatComposerState } from "@/features/chat/hooks/use-chat-composer";
import { useScreenActive } from "@/hooks/use-screen-active";
import type { IslandAttach } from "@/modules/tesseract-island";

import { useFloatingChatStore } from "../store/floating-chat-store";
import { useTakesDrafts } from "./use-floating-host";

const PICKERS: Record<Exclude<IslandAttach, "voice">, PickerSource> = { photos: "library", camera: "camera", files: "files" };

/** Opens the picker or recorder a button outside the app asked for, once, when this composer is in front. */
export function useComposerAttach({ pickSource, startVoice }: ChatComposerState): void {
  const attach = useFloatingChatStore((state) => state.attach);
  const take = useFloatingChatStore((state) => state.takeAttach);
  const foreground = useScreenActive();
  const ready = useTakesDrafts() && foreground;

  useEffect(() => {
    if (!ready || !attach) return;
    const wanted = take();
    if (wanted === "voice") startVoice();
    else if (wanted) pickSource(PICKERS[wanted]);
  }, [ready, attach, take, startVoice, pickSource]);
}
