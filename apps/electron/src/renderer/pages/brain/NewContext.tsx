import { useCallback } from "react";
import { useNavigateTo } from "../../app/navigation";
import { useBrainEditor } from "../../features/brain/hooks/use-brain-editor";
import { BRAIN_EDITOR_LABELS, BRAIN_LABELS } from "../../features/brain/labels";
import { usePageHeader } from "../../shell/header-store";
import { ContextEditor } from "./ContextEditor";

export function NewContext() {
  const navigateTo = useNavigateTo();
  const toList = useCallback(() => navigateTo("brain"), [navigateTo]);
  const editor = useBrainEditor({ id: null, saved: null, onClose: toList });
  usePageHeader({ parent: BRAIN_LABELS.title, title: BRAIN_EDITOR_LABELS.newTitle, onBack: toList });
  return <ContextEditor editor={editor} saveLabel={BRAIN_EDITOR_LABELS.create} />;
}
