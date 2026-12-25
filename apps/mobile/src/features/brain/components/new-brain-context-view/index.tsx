import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";

import { useNewBrainContext } from "../../hooks/use-new-brain-context";
import { BRAIN_EDITOR_COPY } from "../../utils/content";
import BrainEditor from "../brain-editor";

const NewBrainContextView = () => {
  const { editor, saving, headerActions } = useNewBrainContext();
  return (
    <Screen
      scroll={false}
      avoidKeyboard
      header={<Header title={BRAIN_EDITOR_COPY.newTitle} subtitle={editor.dirty ? BRAIN_EDITOR_COPY.unsaved : undefined} actions={headerActions} />}
      testID="new-brain-screen"
    >
      <BrainEditor editor={editor} saving={saving} />
    </Screen>
  );
};

export default NewBrainContextView;
