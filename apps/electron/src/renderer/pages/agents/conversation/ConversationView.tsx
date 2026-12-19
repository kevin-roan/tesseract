import { useMemo, useState } from "react";
import { useScopedClient } from "../../../app/data";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { EmptyState } from "../../../components/EmptyState";
import { Crossfade } from "../../../components/Presence";
import { useSlashCommands } from "../../../features/agents/hooks/use-slash-commands";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { withAppCommands } from "../../../features/agents/slash-commands";
import { cx } from "../../../lib/cx";
import { DiffPanel } from "../../../features/diff/DiffPanel";
import { TerminalsScopeContext } from "../../../features/terminals/scope";
import { PROJECT_TERMINALS } from "../../../features/terminals/project-scope";
import { useProjectTerminalPanel } from "../../../features/terminals/hooks/use-project-terminal-panel";
import { TerminalDock } from "../../projects/detail/TerminalDock";
import { RunTimeline } from "../timeline";
import { AgentShells } from "./AgentShells";
import { ConversationHeader } from "./ConversationHeader";
import { ConversationNotices } from "./ConversationNotices";
import { FollowUpComposer } from "./FollowUpComposer";
import { RunningWork } from "./RunningWork";
import type { ConversationViewProps } from "./types";
import { useConversation } from "./use-conversation";
import styles from "./Conversation.module.css";

export function ConversationView(props: ConversationViewProps) {
  return (
    <TerminalsScopeContext value={PROJECT_TERMINALS}>
      <ConversationViewInner {...props} />
    </TerminalsScopeContext>
  );
}

function ConversationViewInner(props: ConversationViewProps) {
  const { runs, compact = false, active = true, renderSync, className } = props;
  const model = useConversation(props);
  const scoped = useScopedClient() !== null;
  const { run, header, composer, stopDialog } = model;
  const claudeCommands = useSlashCommands(run?.projectId);
  const slashCommands = useMemo(() => withAppCommands(claudeCommands, true), [claudeCommands]);
  const [diffOpen, setDiffOpen] = useState(false);
  const diffProject = run?.projectId ?? null;
  const terminalPanel = useProjectTerminalPanel(diffProject ?? "");
  const shell = !scoped && diffProject ? { tooltip: CONVERSATION_LABELS.openShellTooltip, busy: terminalPanel.creating, open: () => terminalPanel.openKind("shell") } : null;
  const sync =
    run?.projectId && renderSync
      ? renderSync({ projectId: run.projectId, compact, running: model.running, report: model.syncReport })
      : null;

  return (
    <section className={cx(styles.conversation, className)} data-compact={compact || undefined} aria-label={header.title || undefined}>
      <ConversationHeader
        run={run}
        title={header.title}
        project={header.project}
        actions={header.actions}
        sections={header.sections}
        stopping={header.stopping}
        sync={sync}
        onStop={header.requestStop}
        onOpenTerminal={header.openTerminal}
        cli={scoped ? null : header.cli}
        shell={shell}
        onManage={header.manage}
        onBack={props.onBack}
        diff={diffProject ? { open: diffOpen, setOpen: setDiffOpen } : null}
      />
      <TerminalDock panel={terminalPanel}>
      <div className={styles.content}>
      {diffProject && diffOpen ? <DiffPanel key={`${diffProject}:${run?.id}`} projectId={diffProject} runId={run?.id} onClose={() => setDiffOpen(false)} /> : null}
      <ConversationNotices notices={model.notices} />
      <Crossfade id={model.body} className={styles.body} layerClassName={styles.bodyLayer}>
        {model.cleared ? null : model.body === "timeline" && run ? (
          <RunTimeline run={run} events={model.events} runs={runs} now={model.now} />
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
      {scoped ? null : <RunningWork projectId={run?.projectId} />}
      <FollowUpComposer
        value={composer.value}
        onChange={composer.onChange}
        onSubmit={composer.onSubmit}
        busy={composer.busy}
        locked={composer.locked}
        queueing={composer.queueing}
        queued={composer.queued}
        onRemoveQueued={composer.onRemoveQueued}
        attachments={composer.attachments}
        agent={composer.agent}
        model={composer.model}
        onModelChange={composer.onModelChange}
        mode={composer.mode}
        onModeChange={composer.onModeChange}
        onStop={composer.onStop}
        slashCommands={slashCommands}
        projectId={run?.projectId ?? null}
      />
      <AgentShells key={run?.id} runId={run?.id ?? null} running={model.running} active={active} />
      <ConfirmDialog
        open={stopDialog.open}
        heading={CONVERSATION_LABELS.cancelConfirmTitle}
        body={CONVERSATION_LABELS.cancelConfirmBody}
        confirmLabel={CONVERSATION_LABELS.cancelConfirmYes}
        cancelLabel={CONVERSATION_LABELS.cancelConfirmNo}
        onConfirm={stopDialog.confirm}
        onClose={stopDialog.close}
      />
      </div>
      </TerminalDock>
    </section>
  );
}
