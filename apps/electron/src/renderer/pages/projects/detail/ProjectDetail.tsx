import { featureEnabled } from "../../../app/runtime";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useMemo, useRef } from "react";
import { useProjectTerminalPanel } from "../../../features/terminals/hooks/use-project-terminal-panel";
import { PROJECT_TERMINALS } from "../../../features/terminals/project-scope";
import { TerminalsScopeContext } from "../../../features/terminals/scope";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { EmptyState } from "../../../components/EmptyState";
import { Notice } from "../../../components/Notice";
import { OverlayScrollbar } from "../../../components/OverlayScrollbar";
import { Crossfade } from "../../../components/Presence";
import { describeError, useHostRuntime, useSandboxUi, useWindowVisible } from "../../../app/connection";
import { PROJECTS_ICONS } from "../../../features/projects/constants";
import { useDetailPage } from "../../../features/projects/hooks/use-detail-page";
import { useTabHost } from "../../../features/projects/hooks/use-tab-host";
import { CLAUDE_ACCOUNT_LABELS, DETAIL_LABELS, PROJECTS_LABELS } from "../../../features/projects/labels";
import type { ProjectTabId } from "../../../features/projects/types";
import { usePageHeader } from "../../../shell/header-store";
import { reveal } from "../../../theme/motion";
import { RemoveProjectDialog } from "../dialogs/RemoveProjectDialog";
import { RenameProjectDialog } from "../dialogs/RenameProjectDialog";
import { HeaderActions } from "../HeaderActions";
import { HostRepoActions } from "../tabs/host-repo";
import { DetailActions } from "./DetailActions";
import { DetailHeader } from "./DetailHeader";
import { DetailTabs } from "./DetailTabs";
import { TabHost } from "./TabHost";
import { TerminalDock } from "./TerminalDock";
import { EmulatorButtonSlot, useSyncCount, useSyncRefresh } from "./tab-registry";
import styles from "./ProjectDetail.module.css";

export interface ProjectDetailProps {
  projectId: string;
  initialTab: ProjectTabId | null;
  tabAt: number | null;
  onBack(): void;
  onRemoved(): void;
}

export function ProjectDetail(props: ProjectDetailProps) {
  return (
    <TerminalsScopeContext value={PROJECT_TERMINALS}>
      <ProjectDetailView {...props} />
    </TerminalsScopeContext>
  );
}

function ProjectDetailView({ projectId, initialTab, tabAt, onBack, onRemoved }: ProjectDetailProps) {
  const present = useIsPresent();
  const syncCount = useSyncCount(useHostRuntime() || !featureEnabled("sandbox") ? null : projectId);
  const refreshSync = useSyncRefresh();
  const page = useDetailPage({ projectId, initialTab, tabAt, syncCount, refreshSync, onRemoved });
  const sandboxUi = useSandboxUi() && !page.hostRuntime;
  const devicesUi = sandboxUi || page.hostRuntime;
  const { detail, project } = page;
  const terminalPanel = useProjectTerminalPanel(projectId, present && project !== null);
  const visible = useWindowVisible();
  const host = useTabHost(projectId, detail, visible);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const actions = useMemo(
    () => <HeaderActions items={[{ id: "refresh", icon: PROJECTS_ICONS.refresh, label: DETAIL_LABELS.refresh, onClick: page.refresh }]} />,
    [page.refresh],
  );
  usePageHeader({ parent: PROJECTS_LABELS.title, title: page.title, redactTitle: true, actions, onBack });

  const loadError = detail.state.loadError;
  const stateKey = project ? "content" : loadError ? "error" : "loading";

  return (
    <Crossfade id={stateKey} className={styles.root}>
      {!project ? (
        <div className={styles.fill}>
          {loadError ? (
            <EmptyState
              icon={PROJECTS_ICONS.warning}
              title={DETAIL_LABELS.loadFailed}
              message={describeError(loadError)}
              actionLabel={DETAIL_LABELS.tryAgain}
              onAction={page.refresh}
            />
          ) : (
            <EmptyState loading title={DETAIL_LABELS.loading} />
          )}
        </div>
      ) : (
        <TerminalDock panel={terminalPanel}>
          <div className={styles.frame}>
            <div ref={scrollerRef} className={styles.scroller}>
              <div className={styles.body}>
                <DetailHeader
                  project={project}
                  title={page.title}
                  tint={page.tint}
                  properties={page.properties}
                  accountSlot={
                    page.accountOptions ? (
                      <ChoiceDropdown
                        options={page.accountOptions}
                        value={page.accountValue}
                        onChange={page.account.change}
                        tooltip={CLAUDE_ACCOUNT_LABELS.tooltip}
                        disabled={page.account.busy}
                      />
                    ) : null
                  }
                  colorBusy={page.colorBusy}
                  removing={page.removal.checking}
                  onAsk={page.actions.ask}
                  onCopyPath={page.copyPath}
                  onRename={page.openRename}
                  onToggleHidden={page.toggleHidden}
                  onColorChange={page.changeColor}
                  onDelete={() => void page.removal.start()}
                  onError={detail.report}
                >
                  <DetailActions
                    hostRuntime={page.hostRuntime}
                    showDisplay={sandboxUi}
                    display={page.display}
                    displaySlot={
                      EmulatorButtonSlot && devicesUi ? (
                        <EmulatorButtonSlot
                          showDisplay={sandboxUi}
                          hostRuntime={page.hostRuntime}
                          projectId={project.id}
                          projectName={page.title}
                          framework={project.framework}
                          runTargets={detail.state.runTargets}
                          appRuns={detail.state.appRuns}
                          runTargetsError={detail.state.runTargetsError}
                          report={detail.report}
                          onRun={detail.upsertAppRun}
                        />
                      ) : null
                    }
                    hostSlot={sandboxUi ? <HostRepoActions projectId={project.id} projectName={page.title} confidential={project.confidential} report={detail.report} /> : null}
                    onClaudeTerminal={() => terminalPanel.openKind("claude")}
                    onShell={() => terminalPanel.openKind("shell")}
                    onDisplay={page.runDisplay}
                  />
                </DetailHeader>
                <AnimatePresence initial={false}>
                  {detail.notice ? (
                    <motion.div key="notice" variants={reveal} initial="initial" animate="animate" exit="exit">
                      <Notice
                        className={styles.notice}
                        tone="danger"
                        message={detail.notice.message}
                        actionLabel={detail.notice.action?.label ?? DETAIL_LABELS.dismiss}
                        onAction={() => {
                          const action = detail.notice?.action;
                          detail.dismissNotice();
                          action?.run();
                        }}
                      />
                    </motion.div>
                  ) : null}
                </AnimatePresence>
                <section className={styles.card} aria-label={DETAIL_LABELS.sections}>
                  <DetailTabs tabs={page.tabs} selected={page.tab} onChange={page.setTab} />
                  <TabHost tab={page.tab} project={project} state={detail.state} runs={detail.runs} host={host} />
                </section>
              </div>
              <RenameProjectDialog open={page.renameOpen} project={project} onRenamed={detail.setProject} onClose={page.closeRename} />
              <RemoveProjectDialog
                prompt={page.removal.prompt}
                open={page.removal.open}
                onConfirm={() => void page.removal.confirm()}
                onClose={page.removal.cancel}
              />
            </div>
            <OverlayScrollbar target={scrollerRef} />
          </div>
        </TerminalDock>
      )}
    </Crossfade>
  );
}
