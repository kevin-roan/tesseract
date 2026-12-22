import type { Project } from "@tesseract/protocol";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { EmptyState } from "../../components/EmptyState";
import type { LauncherConfig } from "../../features/terminals/constants";
import type { TerminalsWorkspace } from "../../features/terminals/hooks/use-terminals-workspace";
import { DRAWER_VARIANTS, SCRIM_VARIANTS } from "../../features/terminals/motion";
import type { PlaceholderModel, TerminalsEmptyModel } from "../../features/terminals/types";
import { fade } from "../../theme/motion";
import { DeleteSessionDialog } from "./DeleteSessionDialog";
import { DiffPanel } from "../../features/diff/DiffPanel";
import { SessionsSidebar } from "./SessionsSidebar";
import { TerminalStage } from "./TerminalStage";
import { TerminalToolbar } from "./TerminalToolbar";
import { ZoomBadge } from "./ZoomBadge";
import styles from "./TerminalsPage.module.css";

export interface TerminalsLayoutProps {
  page: TerminalsWorkspace;
  empty: TerminalsEmptyModel | null;
  onEmptyAction?: (() => void) | null;
  onEmptySecondary?: (() => void) | null;
  launchers: readonly LauncherConfig[];
  placeholder: PlaceholderModel;
  projects?: readonly Project[] | null;
  children?: ReactNode;
}

export function TerminalsLayout({ page, empty, onEmptyAction, onEmptySecondary, launchers, placeholder, projects, children }: TerminalsLayoutProps) {
  const { layout, actions } = page;
  const launch = (kind: PlaceholderModel["primaryKind"] | null) => {
    if (kind) void actions.launch({ kind, projectId: null });
  };

  const sidebar = (onHide: () => void) => (
    <SessionsSidebar
      rows={page.rows}
      count={page.count}
      selectedId={page.selectedId}
      creating={page.creating}
      launchers={launchers}
      projects={projects}
      onSelect={actions.select}
      onDelete={actions.requestClose}
      onLaunch={(request) => void actions.launch(request)}
      onHide={onHide}
    />
  );

  return (
    <div ref={layout.ref} className={styles.page}>
      <AnimatePresence initial={false} mode="popLayout">
        {empty ? (
          <motion.div key="empty" className={styles.layer} variants={fade} initial="initial" animate="animate" exit="exit">
            <EmptyState
              title={empty.title}
              message={empty.message}
              loading={empty.loading}
              icon={empty.icon}
              actionLabel={empty.actionLabel ?? undefined}
              onAction={onEmptyAction ?? undefined}
              secondaryLabel={empty.secondaryLabel ?? undefined}
              onSecondary={onEmptySecondary ?? undefined}
            />
          </motion.div>
        ) : (
          <motion.div key="main" className={styles.layer} variants={fade} initial="initial" animate="animate" exit="exit">
            <div className={styles.split} style={layout.measured ? undefined : { visibility: "hidden" }}>
              {layout.docked ? (
                <aside className={styles.sidebar} style={{ width: layout.sidebarWidth }}>
                  {sidebar(layout.hideSidebar)}
                </aside>
              ) : null}
              <section className={styles.content}>
                {page.toolbarVisible ? (
                  <TerminalToolbar
                    collapsed={!layout.docked}
                    session={page.toolbarSession}
                    menu={page.menus.toolbar}
                    diff={page.diff}
                    canSplit={page.canSplit}
                    onSplit={page.split}
                    onToggleSidebar={layout.showSidebar}
                    onRestart={() => page.selectedId && actions.restart(page.selectedId)}
                    onClose={() => page.selectedId && actions.requestClose(page.selectedId)}
                  />
                ) : null}
                <div className={styles.stage}>
                  <TerminalStage
                    stageRef={page.stageRef}
                    attached={page.attached}
                    selectedId={page.selectedId}
                    background={page.background}
                    banner={page.banner}
                    creating={page.creating}
                    contextMenu={page.menus.context}
                    placeholder={placeholder}
                    layout={page.stageLayout}
                    onActivate={page.activate}
                    onBannerAction={page.onBannerAction}
                    onPrimary={() => launch(placeholder.primaryKind)}
                    onSecondary={() => launch(placeholder.secondaryKind)}
                  />
                  {page.zoomed ? <ZoomBadge onUnzoom={page.unzoom} /> : null}
                  {page.diff?.open ? <DiffPanel key={page.diff.projectId} projectId={page.diff.projectId} onClose={() => page.diff?.setOpen(false)} /> : null}
                </div>
              </section>
              <AnimatePresence>
                {layout.drawerOpen ? (
                  <>
                    <motion.div key="scrim" className={styles.scrim} variants={SCRIM_VARIANTS} initial="hidden" animate="shown" exit="hidden" onClick={layout.closeDrawer} />
                    <motion.aside key="drawer" className={styles.drawer} style={{ width: layout.sidebarWidth }} variants={DRAWER_VARIANTS} initial="hidden" animate="shown" exit="hidden">
                      {sidebar(layout.closeDrawer)}
                    </motion.aside>
                  </>
                ) : null}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <DeleteSessionDialog target={page.confirm} onConfirm={page.confirmClose} onClose={page.cancelConfirm} />
      {children}
    </div>
  );
}
