import type { BrainContextDetail } from "@tesseract/protocol";
import { useCallback, useMemo } from "react";
import { describeError } from "../../app/connection";
import { useNavigateTo } from "../../app/navigation";
import { ActionButton } from "../../components/ActionButton";
import { EmptyState } from "../../components/EmptyState";
import { MarkdownView } from "../../components/MarkdownView";
import { Notice } from "../../components/Notice";
import { PageBody } from "../../components/PageBody";
import { Text } from "../../components/Text";
import { BRAIN_ICON, BRAIN_MAX_WIDTH } from "../../features/brain/constants";
import { useBrainCommands, type BrainCommands } from "../../features/brain/hooks/use-brain-commands";
import { useBrainContext } from "../../features/brain/hooks/use-brain-contexts";
import { useBrainEditor } from "../../features/brain/hooks/use-brain-editor";
import { useBrainProjects } from "../../features/brain/hooks/use-brain-projects";
import { BRAIN_DETAIL_LABELS as L, BRAIN_LABELS } from "../../features/brain/labels";
import { brainProjectName, canRefresh, detailView, hasText } from "../../features/brain/model";
import { formatRelativeTime } from "../../features/projects/format";
import { usePageHeader } from "../../shell/header-store";
import { HeaderActions } from "../projects/HeaderActions";
import { ContextEditor } from "./ContextEditor";
import { DeleteContextDialog } from "./DeleteContextDialog";
import styles from "./Brain.module.css";

export function BrainDetail({ id }: { id: string }) {
  const navigateTo = useNavigateTo();
  const toList = useCallback(() => navigateTo("brain"), [navigateTo]);
  const { context, error, refresh } = useBrainContext(id);
  const commands = useBrainCommands(toList);
  const view = detailView(context, error);
  const editor = useBrainEditor({ id, saved: context, onClose: () => undefined });
  const { editing, start } = editor;
  const shown = view === "deleted" ? null : context;

  const actions = useMemo(() => (shown && !editing ? <DetailActions context={shown} commands={commands} onEdit={start} /> : null), [shown, editing, commands, start]);
  usePageHeader({ parent: BRAIN_LABELS.title, title: shown?.title ?? null, redactTitle: true, actions, onBack: toList });

  return (
    <>
      {view === "deleted" ? (
        <div className={styles.state}>
          <EmptyState
            title={L.deletedTitle}
            message={editor.error ?? (editor.keep ? L.deletedUnsaved : L.deletedMessage)}
            icon={BRAIN_ICON}
            actionLabel={editor.keep ? L.keepText : L.back}
            onAction={editor.keep ?? toList}
            secondaryLabel={L.back}
            onSecondary={editor.keep ? toList : undefined}
          />
        </div>
      ) : context && editing ? (
        <ContextEditor editor={editor} />
      ) : context && view === "content" ? (
        <ContextBody context={context} commands={commands} />
      ) : (
        <div className={styles.state}>
          {view === "error" ? (
            <EmptyState title={L.errorTitle} message={describeError(error)} icon="failed" actionLabel={BRAIN_LABELS.retry} onAction={refresh} />
          ) : view === "failed" && context ? (
            <EmptyState
              title={L.failedTitle}
              message={context.error ?? BRAIN_LABELS.failed}
              icon="failed"
              {...(canRefresh(context) ? { actionLabel: BRAIN_LABELS.retry, onAction: () => commands.update(context) } : {})}
            />
          ) : (
            <EmptyState loading title={view === "writing" ? L.writingTitle : L.loading} message={view === "writing" ? L.writingMessage : null} />
          )}
        </div>
      )}
      <DeleteContextDialog deletion={commands.deletion} />
    </>
  );
}

function DetailActions({ context, commands, onEdit }: { context: BrainContextDetail; commands: BrainCommands; onEdit(): void }) {
  return (
    <>
      {hasText(context) ? <ActionButton size="sm" variant="flat" icon="compose" label={BRAIN_LABELS.startChat} onClick={() => commands.startChat(context)} /> : null}
      <HeaderActions
        items={[
          ...(context.state === "writing" ? [] : [{ id: "edit", icon: "edit" as const, label: BRAIN_LABELS.edit, onClick: onEdit }]),
          ...(canRefresh(context) ? [{ id: "update", icon: "refresh" as const, label: BRAIN_LABELS.updateFromChat, onClick: () => commands.update(context) }] : []),
          { id: "delete", icon: "delete" as const, label: BRAIN_LABELS.delete, onClick: () => commands.requestDelete(context) },
        ]}
      />
    </>
  );
}

function ContextBody({ context, commands }: { context: BrainContextDetail; commands: BrainCommands }) {
  const { names } = useBrainProjects();
  const openChat = commands.chatOpener(context);
  return (
    <PageBody label={context.title} maxWidth={BRAIN_MAX_WIDTH}>
      <div className={styles.meta}>
        <Text variant="caption" color="text-secondary" data-private={context.projectId ? "" : undefined}>
          {brainProjectName(context.projectId, names)}
        </Text>
        <Text variant="caption" color="text-tertiary">
          {L.updated(formatRelativeTime(context.updatedAt))}
        </Text>
        <Text variant="caption" color="text-tertiary">
          {L.characters(context.characters)}
        </Text>
        {openChat ? <ActionButton size="sm" variant="flat" icon="agents" label={L.openChat} onClick={openChat} /> : null}
      </div>
      {context.state === "writing" ? <Notice tone="info" message={L.updatingNotice} /> : null}
      {context.state !== "writing" && context.error ? (
        <Notice
          tone="danger"
          title={L.updateFailedTitle}
          message={context.error}
          {...(canRefresh(context) ? { actionLabel: BRAIN_LABELS.retry, onAction: () => commands.update(context) } : {})}
        />
      ) : null}
      <div data-private="">
        <MarkdownView text={context.content} />
      </div>
      <Text variant="caption" color="text-tertiary" selectable wrap lines={null} data-private="">
        {context.path}
      </Text>
    </PageBody>
  );
}
