import { useCallback } from "react";
import { LIMITS, type AgentRun, type StartAgentRun } from "@tesseract/protocol";

import { useUploadFile } from "@/features/attachments/hooks/use-upload-file";
import { admitFiles, defaultPromptFor, uploadKindOf } from "@/features/attachments/utils/files";
import { DEFAULT_AGENT_MODE } from "@/features/chat/utils/modes";
import { useIslandStore } from "@/features/island/store/island-store";
import { fileFromUri, mergeDraftText } from "@/features/island/utils/shared";
import { useStartAgentRun } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { describeError } from "@/features/sandbox/utils/errors";
import { useDefaultChoice } from "@/features/chat/hooks/use-default-choice";
import { completeAction, type IslandActionResult } from "@/modules/tesseract-island";

import { reachComputer } from "../services/reach-computer";
import { useQuickRunsStore } from "../store/quick-runs-store";

/** What a chat asked from outside the app starts with: an untouched floating composer. */
export const QUICK_ASK_DEFAULTS = { mode: DEFAULT_AGENT_MODE, projectId: null } as const;

export type QuickAsk = { id?: string; text?: string; uris?: string[] };

/** Starts a new chat without a screen; whatever fails to go out waits as a draft for the next composer. */
export function useQuickAsk() {
  const upload = useUploadFile();
  const { mutateAsync: start } = useStartAgentRun();
  const defaultChoice = useDefaultChoice();

  return useCallback(
    async ({ id, text = "", uris = [] }: QuickAsk): Promise<AgentRun | null> => {
      const files = uris.map(fileFromUri);
      const prompt = text.trim();
      let result: IslandActionResult = { ok: false, message: "Nothing to send." };
      let run: AgentRun | null = null;
      if (prompt || files.length > 0) {
        try {
          if (prompt.length > LIMITS.maxPromptLength) throw new Error("The message is too long.");
          const { accepted, rejected } = admitFiles(files, 0);
          if (rejected.length > 0) throw new Error(rejected.join(" "));
          await reachComputer();
          const choice = await defaultChoice();
          const uploads = await Promise.all(accepted.map((file) => upload(file)));
          const { projectId, ...defaults } = QUICK_ASK_DEFAULTS;
          const body: StartAgentRun = {
            ...defaults,
            autoTitle: true,
            ...choice,
            prompt: prompt || defaultPromptFor(accepted.map(({ mimeType }) => ({ kind: uploadKindOf(mimeType) }))),
            ...(projectId ? { projectId } : {}),
            ...(uploads.length > 0 ? { attachmentIds: uploads.map((item) => item.id) } : {}),
          };
          run = await start(body);
          useQuickRunsStore.getState().add(run.id);
          result = { ok: true, message: "Sent." };
        } catch (error) {
          const { pendingDraft, setPendingDraft } = useIslandStore.getState();
          setPendingDraft({
            text: mergeDraftText(pendingDraft?.text ?? "", prompt) || null,
            files: [...(pendingDraft?.files ?? []), ...files],
            source: pendingDraft?.source ?? "share",
          });
          result = { ok: false, message: `${describeError(error)} Your message is kept as a draft in Tesseract.` };
        }
      }
      if (id) await completeAction(id, result).catch(() => undefined);
      return run;
    },
    [upload, start, defaultChoice],
  );
}
