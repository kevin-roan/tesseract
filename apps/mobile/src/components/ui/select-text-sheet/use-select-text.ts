import { useCallback } from "react";

import { Clipboard, copyToClipboard } from "@/lib/clipboard";
import { playHaptic } from "@/lib/haptics";

import { showToast } from "../toast";
import { SELECT_TEXT_COPY } from "./copy";
import { useSelectTextStore } from "./store";

export function useSelectText() {
  const request = useSelectTextStore((state) => state.request);
  const dismiss = useSelectTextStore((state) => state.dismiss);
  const plainText = request?.text ?? "";
  const rawText = request?.rawText;
  const hasMarkdown = Boolean(rawText && rawText !== plainText);

  const copyText = useCallback(
    async (value: string, message: string) => {
      const ok = await copyToClipboard(value);
      if (!ok) return;
      playHaptic("selection");
      dismiss();
      showToast({ message, tone: "success" });
    },
    [dismiss],
  );

  const copyAll = useCallback(() => copyText(plainText, SELECT_TEXT_COPY.copied), [copyText, plainText]);
  const copyMarkdown = useCallback(
    () => copyText(rawText ?? "", SELECT_TEXT_COPY.copiedMarkdown),
    [copyText, rawText],
  );

  return {
    request,
    plainText,
    hasMarkdown,
    canCopy: Clipboard !== null,
    dismiss,
    copyAll,
    copyMarkdown,
  };
}
