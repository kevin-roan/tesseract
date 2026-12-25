import { useIsPresent } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useScopedClient } from "../../../app/data";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { EmptyState } from "../../../components/EmptyState";
import { Crossfade } from "../../../components/Presence";
import { useFileMentions } from "../../../features/agents/hooks/use-file-mentions";
import { useSlashCommands } from "../../../features/agents/hooks/use-slash-commands";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { withAppCommands } from "../../../features/agents/slash-commands";
import { cx } from "../../../lib/cx";
import { DiffPanel } from "../../../features/diff/DiffPanel";
import { SpeechBar } from "../../../features/speech";
import { TerminalsScopeContext } from "../../../features/terminals/scope";
import { PROJECT_TERMINALS } from "../../../features/terminals/project-scope";
import { useProjectTerminalPanel } from "../../../features/terminals/hooks/use-project-terminal-panel";
import { TerminalDock } from "../../projects/detail/TerminalDock";
import { RunTimeline } from "../timeline";
import { PreviousChat } from "../timeline/PreviousChat";
import { SessionHistory } from "../timeline/SessionHistory";
import { AccountCarryDialog } from "./AccountCarryDialog";
import { AgentShells } from "./AgentShells";
import { ConversationHeader } from "./ConversationHeader";
import { FollowUpComposer } from "./FollowUpComposer";
import { HandoffDialog } from "./HandoffDialog";
import { PreviewHeader } from "./PreviewHeader";
import { QuestionCard } from "./QuestionCard";
import { RunningWork } from "./RunningWork";
import type { ConversationViewProps } from "./types";
import { useConversation } from "./use-conversation";
import { useConversationCommands } from "./use-conversation-commands";
import { useOutsideHistory } from "./use-outside-history";
import { useReplyIds, useSpokenIds } from "./use-reply-ids";
import styles from "./Conversation.module.css";

export function ConversationView(props: ConversationViewProps) {
  return (
    <TerminalsScopeContext value={PROJECT_TERMINALS}>
      <ConversationViewInner {...props} />
    </TerminalsScopeContext>
  );
}

function ConversationViewInner(props: ConversationViewProps) {
  const { compact = false, active = true, autoFocus, renderSync, preview, className } = props;
  const onScreen = useIsPresent() && active;
  const model = useConversation(props);
  const scoped = useScopedClient() !== null;
  const { run, header, composer, stopDialog, question } = model;
  const fileMentions = useFileMentions(run?.projectId);
  const claudeCommands = useSlashCommands(run?.projectId, run?.agent ?? null);
  const slashCommands = useMemo(() => withAppCommands(claudeCommands, true), [claudeCommands]);
  const visibleRuns = model.cleared ? undefined : model.runs;
  const replyIds = useReplyIds(onScreen && !model.blank ? run : null, visibleRuns);
  const outside = useOutsideHistory(run, visibleRuns);
  const spokenIds = useSpokenIds(replyIds, outside?.messages);
  const before =
    model.previousChatId || outside ? (
      <>
        {model.previousChatId ? (
          <PreviousChat
            runId={model.previousChatId}
            runs={model.runs}
            claudeTitles={model.claudeChatTitles}
            onOpen={props.onSelectRun}
          />
        ) : null}
        {outside ? <SessionHistory {...outside} /> : null}
      </>
    ) : null;
  const [diffOpen, setDiffOpen] = useState(false);
  const diffProject = run?.projectId ?? null;
  const terminalPanel = useProjectTerminalPanel(diffProject ?? "", onScreen && !scoped);
  const diff = diffProject ? { open: diffOpen, setOpen: setDiffOpen } : null;
  useConversationCommands({ model, panel: terminalPanel, diff, scoped, enabled: onScreen });
  const shell = !scoped && diffProject ? { tooltip: CONVERSATION_LABELS.openShellTooltip, busy: terminalPanel.creating, open: () => terminalPanel.openKind("shell") } : null;
  const sync =
    run?.projectId && renderSync
      ? renderSync({ projectId: run.projectId, compact, running: model.running, report: model.syncReport })
      : null;

  const unsent = composer.value.trim() !== "" || composer.attachments.hasItems || composer.brain.hasItems;
  const onUnsentChange = preview?.onUnsentChange;
  useEffect(() => onUnsentChange?.(unsent), [onUnsentChange, unsent]);

  return (
    <section className={cx(styles.conversation, className)} data-compact={compact || undefined} aria-label={header.title || undefined}>
      {preview ? (
        <PreviewHeader run={run} title={header.title} project={header.project} fork={header.origin?.fork} onExpand={() => preview.onExpand(run?.id ?? props.runId)} onClose={preview.onClose} />
      ) : (
        <ConversationHeader
          run={run}
          title={header.title}
          project={header.project}
          actions={header.actions}
          sections={header.sections}
          origin={header.origin}
          stopping={header.stopping}
          retrying={header.retrying}
          sync={sync}
          onStop={header.requestStop}
          onRetry={header.onRetry}
          onOpenTerminal={header.openTerminal}
          cli={scoped ? null : header.cli}
          shell={shell}
          onManage={header.manage}
          onBack={props.onBack}
          diff={diff}
        />
      )}
      <TerminalDock panel={terminalPanel}>
      <div className={styles.content}>
      {diffProject && diffOpen ? <DiffPanel key={`${diffProject}:${run?.id}`} projectId={diffProject} runId={run?.id} onClose={() => setDiffOpen(false)} /> : null}
      <Crossfade id={model.body} className={styles.body} layerClassName={styles.bodyLayer}>
        {model.blank ? null : model.body === "timeline" && run ? (
          <RunTimeline
            run={run}
            events={model.events}
            runs={visibleRuns}
            now={model.now}
            onFork={model.openFork}
            onRetry={header.onRetry}
            retrying={header.retrying}
            onOpenRun={props.onSelectRun}
            before={before}
          />
        ) : model.body === "error" ? (
          <EmptyState
            title={CONVERSATION_LABELS.loadFailedTitle}
            message={model.error}
            icon="warning"
            actionLabel={CONVERSATION_LABELS.retry}
            onAction={model.reload}
          />
        ) : (
          <EmptyState title={CONVERSATION_LABELS.loading} loading />
        )}
      </Crossfade>
      <SpeechBar ids={spokenIds} />
      {scoped ? null : <RunningWork projectId={run?.projectId} />}
      {question.pending ? <QuestionCard key={question.pending.id} question={question.pending} agentName={composer.provider.name} busy={question.busy} onAnswer={question.answer} /> : null}
      <FollowUpComposer
        notices={model.notices}
        autoFocus={autoFocus}
        focusKey={composer.focusKey}
        value={composer.value}
        onChange={composer.onChange}
        onSubmit={composer.onSubmit}
        busy={composer.busy}
        locked={composer.locked}
        queueing={composer.queueing}
        queued={composer.queued}
        onRemoveQueued={composer.onRemoveQueued}
        attachments={composer.attachments}
        brain={composer.brain}
        needsMe={composer.needsMe}
        brainChat={composer.brainChat}
        provider={composer.provider}
        manageProviders={composer.manageProviders}
        model={composer.model}
        onModelChange={composer.onModelChange}
        effort={composer.effort}
        onEffortChange={composer.onEffortChange}
        mode={composer.mode}
        onModeChange={composer.onModeChange}
        onStop={composer.onStop}
        onClear={composer.onClear}
        canClear={onScreen && composer.canClear}
        slashCommands={slashCommands}
        fileMentions={fileMentions}
        projectId={run?.projectId ?? null}
      />
      <AgentShells key={run?.id} runId={run?.id ?? null} running={model.running} active={active} />
      <ConfirmDialog
        open={stopDialog.open}
        heading={CONVERSATION_LABELS.cancelConfirmTitle(composer.provider.name)}
        body={CONVERSATION_LABELS.cancelConfirmBody}
        confirmLabel={CONVERSATION_LABELS.cancelConfirmYes}
        cancelLabel={CONVERSATION_LABELS.cancelConfirmNo}
        onConfirm={stopDialog.confirm}
        onClose={stopDialog.close}
      />
      <AccountCarryDialog carry={model.carry} />
      <HandoffDialog handoff={model.handoff} />
      </div>
      </TerminalDock>
    </section>
  );
}
