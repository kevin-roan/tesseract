import Notice from "@/components/ui/notice";

import type { BrainContextScreenState } from "../../hooks/use-brain-context-screen";
import { BRAIN_EDITOR_COPY } from "../../utils/content";

export type EditNoticeProps = { screen: BrainContextScreenState };

/** What happened to a context elsewhere while it is being edited here. */
const EditNotice = ({ screen }: EditNoticeProps) => {
  const { editor, gone, writing } = screen;
  if (gone) return <Notice tone="warning" title={BRAIN_EDITOR_COPY.deletedTitle} message={BRAIN_EDITOR_COPY.deletedMessage} testID="brain-edit-deleted" />;
  if (writing) return <Notice tone="info" message={BRAIN_EDITOR_COPY.writing} testID="brain-edit-writing" />;
  if (!editor?.conflicted) return null;
  return (
    <Notice
      tone="warning"
      title={BRAIN_EDITOR_COPY.conflictTitle}
      message={BRAIN_EDITOR_COPY.conflictMessage}
      actionLabel={BRAIN_EDITOR_COPY.useNew}
      onAction={editor.takeSaved}
      testID="brain-edit-conflict"
    />
  );
};

export default EditNotice;
