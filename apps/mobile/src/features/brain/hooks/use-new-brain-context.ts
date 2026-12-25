import { useCallback, useMemo } from "react";
import { CheckIcon, XIcon } from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import { showToast } from "@/components/ui/toast";
import { describeError } from "@/features/sandbox/utils/errors";

import { BRAIN_COPY, BRAIN_EDITOR_COPY } from "../utils/content";
import { isNotFound } from "../utils/contexts";
import { EMPTY_FIELDS } from "../utils/draft";
import { useBrainEditor } from "./use-brain-editor";
import { useCreateBrainContext } from "./use-brain-mutations";
import { useBrainNavigation } from "./use-brain-navigation";

/** Writes a context by hand. */
export function useNewBrainContext() {
  const nav = useBrainNavigation();
  const editor = useBrainEditor(EMPTY_FIELDS);
  const { mutateAsync, isPending } = useCreateBrainContext();
  const { fields, complete, release } = editor;

  const save = useCallback(async () => {
    if (!complete || isPending) return;
    try {
      const context = await mutateAsync({ title: fields.title.trim(), content: fields.content.trim(), projectId: fields.projectId });
      release();
      nav.replaceWith(context.id);
    } catch (error) {
      const reason = isNotFound(error) ? BRAIN_COPY.unsupportedMessage : describeError(error);
      showToast({ message: `${BRAIN_EDITOR_COPY.saveFailed}: ${reason}`, tone: "danger" });
    }
  }, [complete, isPending, mutateAsync, fields, release, nav]);

  const headerActions = useMemo<HeaderAction[]>(
    () => [
      { id: "cancel", icon: XIcon, label: BRAIN_EDITOR_COPY.cancel, onPress: nav.back, disabled: isPending },
      { id: "save", icon: CheckIcon, label: BRAIN_EDITOR_COPY.save, onPress: () => void save(), disabled: !complete, loading: isPending },
    ],
    [nav, save, complete, isPending],
  );

  return { editor, saving: isPending, headerActions };
}
