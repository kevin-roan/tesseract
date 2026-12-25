import { BrainIcon, ChatCircleIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";

import { useBrainContextScreen } from "../../hooks/use-brain-context-screen";
import { BRAIN_CONTEXT_COPY, BRAIN_COPY, BRAIN_EDITOR_COPY } from "../../utils/content";
import { contextBadge, hasText } from "../../utils/contexts";
import BrainDetail from "../brain-detail";
import BrainEditor from "../brain-editor";
import EditNotice from "../brain-editor/edit-notice";

export type BrainContextViewProps = { contextId: string };

const BrainContextView = ({ contextId }: BrainContextViewProps) => {
  const screen = useBrainContextScreen(contextId);
  const { context, editor, nav } = screen;

  if (!context) {
    return (
      <Screen header={<Header title={BRAIN_COPY.title} onBack={nav.back} />} testID="brain-context-screen">
        {screen.gone ? (
          <EmptyState
            icon={BrainIcon}
            title={BRAIN_CONTEXT_COPY.missingTitle}
            message={BRAIN_CONTEXT_COPY.missingMessage}
            actionLabel={BRAIN_CONTEXT_COPY.openBrain}
            onAction={nav.replaceWithList}
          />
        ) : screen.error ? (
          <EmptyState icon={BrainIcon} title={BRAIN_CONTEXT_COPY.failed} message={screen.error} actionLabel={BRAIN_COPY.retry} onAction={screen.retry} />
        ) : (
          <EmptyState loading title={BRAIN_CONTEXT_COPY.loading} />
        )}
      </Screen>
    );
  }

  if (editor) {
    return (
      <Screen
        scroll={false}
        avoidKeyboard
        header={<Header title={BRAIN_EDITOR_COPY.editTitle} subtitle={editor.dirty ? BRAIN_EDITOR_COPY.unsaved : undefined} actions={screen.headerActions} />}
        testID="brain-context-screen"
      >
        <BrainEditor editor={editor} saving={screen.saving} notice={<EditNotice screen={screen} />} />
      </Screen>
    );
  }

  const badge = contextBadge(context);
  return (
    <Screen
      header={
        <Header
          title={context.title}
          subtitle={badge?.label ?? screen.project ?? BRAIN_COPY.general}
          tone={badge?.tone}
          live={screen.writing}
          onBack={nav.back}
          actions={screen.headerActions}
        />
      }
      footer={<Button label={BRAIN_CONTEXT_COPY.start} icon={ChatCircleIcon} stretch disabled={!hasText(context)} onPress={screen.startChat} testID="brain-start-chat" />}
      refreshing={screen.refreshing}
      onRefresh={screen.reload}
      testID="brain-context-screen"
    >
      <BrainDetail context={context} screen={screen} />
    </Screen>
  );
};

export default BrainContextView;
