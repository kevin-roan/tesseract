import { Fragment, useMemo, useRef } from "react";
import { useLocation } from "react-router";
import { ROUTE, type PageId } from "../../shared/routes";
import { useConnectionView, useHostRuntime, useInboxCounts, useSandboxUi } from "../app/connection";
import { useShortcutKeys } from "../app/shortcuts/use-keymap";
import { useNavigateTo, usePreferencesRoute } from "../app/navigation";
import { pagesBySection } from "../app/registry/pages";
import { currentPlatform } from "../app/runtime";
import { openConversationSearch } from "../app/palette";
import { ActionMenu, useActionMenu } from "../components/ActionMenu";
import { BrandWordmark } from "../components/BrandWordmark";
import { IconButton } from "../components/IconButton";
import {
  Sidebar,
  SidebarContainers,
  SidebarNav,
  SidebarNavRow,
  SidebarProjects,
  SidebarRunList,
  SidebarSection,
  SidebarSelectionBar,
  WorkspaceSwitcher,
} from "../components/Sidebar";
import { BackgroundSpeech } from "../features/speech";
import { VERDICT_ICON } from "../features/verdicts/constants";
import { SELECTION_LABELS } from "../features/verdicts/labels";
import { SidebarComposer } from "../components/SidebarComposer";
import { Titlebar } from "../components/Titlebar";
import { pageKeyOf } from "../app/feedback";
import { AttachmentDrafts } from "../pages/agents/shared/AttachmentDrafts";
import { BrainButton } from "../pages/agents/shared/BrainButton";
import { BrainDrafts } from "../pages/agents/shared/BrainChips";
import { ChoicePickers } from "../pages/agents/shared/ChoicePickers";
import { useComposerProject } from "./hooks/use-composer-project";
import { useHistoryNav } from "./hooks/use-history-nav";
import { useMainMenu } from "./hooks/use-main-menu";
import { ipc } from "../lib/ipc";
import { useSidebarComposer } from "./hooks/use-sidebar-composer";
import { useSidebarContainers } from "./hooks/use-sidebar-containers";
import { useSidebarProjects } from "./hooks/use-sidebar-projects";
import { useOpenSpokenChat } from "./hooks/use-open-spoken-chat";
import { useProjectMenu } from "./hooks/use-project-menu";
import { useSidebarVerdicts } from "./hooks/use-sidebar-verdicts";
import { ProjectColorDialog } from "../pages/projects/dialogs/ProjectColorDialog";
import { RenameProjectDialog } from "../pages/projects/dialogs/RenameProjectDialog";
import { RemoveProjectDialog } from "../pages/projects/dialogs/RemoveProjectDialog";
import { useSidebarVisibility } from "./hooks/use-sidebar-visibility";
import { openShellDialog } from "./hooks/use-shell-dialogs";
import { SHELL_LABELS } from "./labels";
import { openMachineDialog, useMachines } from "../features/machines";
import { useComposerVoice } from "../features/voice";
import { useFileMentions } from "../features/agents/hooks/use-file-mentions";
import { useSlashCommands } from "../features/agents/hooks/use-slash-commands";
import { withAppCommands } from "../features/agents/slash-commands";
import { useProcessesCount } from "../features/processes/hooks/use-processes-count";
import { MachineMenu } from "./machines/MachineMenu";
import styles from "./Shell.module.css";

export interface ShellSidebarProps {
  collapsed: boolean;
}

function SidebarHeader({ collapsed }: ShellSidebarProps) {
  const navigateTo = useNavigateTo();
  const menu = useMainMenu();
  const shortcut = useShortcutKeys();
  const history = useHistoryNav();
  const visibility = useSidebarVisibility();
  const recentMenu = useActionMenu();
  const switcher = useRef<HTMLButtonElement>(null);
  const recentButton = useRef<HTMLButtonElement>(null);
  // The macOS traffic lights leave no room for the wordmark next to the history buttons.
  const brandBelow = currentPlatform() === "darwin";
  return (
    <>
      <Titlebar
        variant="sidebar"
        divider={collapsed}
        controls={collapsed}
        start={
          <div className={styles.headerStart}>
            {brandBelow ? null : <BrandWordmark name={SHELL_LABELS.appName} className={styles.headerBrand} />}
            <div className={styles.historyNav}>
              <IconButton icon="back" label={SHELL_LABELS.history.back} shortcut={shortcut("back")} size={24} disabled={!history.canGoBack} onClick={history.back} />
              <IconButton icon="forward" label={SHELL_LABELS.history.forward} shortcut={shortcut("forward")} size={24} disabled={!history.canGoForward} onClick={history.forward} />
              <IconButton
                ref={recentButton}
                icon="history"
                label={SHELL_LABELS.history.recent}
                size={24}
                checked={recentMenu.open}
                disabled={!history.hasRecent}
                onClick={(event) => (recentMenu.open ? recentMenu.close() : recentMenu.openBelow(event.currentTarget))}
              />
            </div>
          </div>
        }
        end={collapsed ? undefined : <IconButton icon="sidebar" label={SHELL_LABELS.hideSidebar} shortcut={shortcut("toggleSidebar")} size={24} onClick={visibility.hide} />}
      />
      {brandBelow ? (
        <div className={styles.brandRow}>
          <BrandWordmark name={SHELL_LABELS.appName} />
        </div>
      ) : null}
      <div className={styles.workspaceRow}>
        <WorkspaceSwitcher
          ref={switcher}
          name={menu.name ?? undefined}
          tooltip={menu.tooltip}
          open={menu.menu.open}
          onClick={(event) => menu.toggle(event.currentTarget)}
        />
        <div className={styles.workspaceActions}>
          <IconButton icon="search" label={SHELL_LABELS.search} shortcut={shortcut("conversationSearch")} onClick={() => openConversationSearch()} />
          <IconButton icon="compose" label={SHELL_LABELS.compose} shortcut={shortcut("newConversation")} variant="filled" onClick={() => navigateTo("agents", { new: true })} />
        </div>
      </div>
      <ActionMenu
        anchor={recentMenu.anchor}
        sections={history.sections}
        onClose={recentMenu.close}
        ariaLabel={SHELL_LABELS.history.recent}
        ignoreRef={recentButton}
      />
      <MachineMenu
        anchor={menu.menu.anchor}
        machines={menu.machines}
        sections={menu.sections}
        network={menu.network}
        onConnect={menu.connectNetwork}
        onSwitch={menu.switchTo}
        onRemove={(id) => openMachineDialog({ kind: "remove", id })}
        onClose={menu.menu.close}
        ariaLabel={SHELL_LABELS.menu.label}
        ignoreRef={switcher}
      />
    </>
  );
}

function SidebarFooter({ collapsed }: ShellSidebarProps) {
  const shortcut = useShortcutKeys();
  const composer = useSidebarComposer();
  const visibility = useSidebarVisibility();
  const voice = useComposerVoice(composer.value, composer.setValue, { visible: !collapsed && !visibility.hidden });
  const fileMentions = useFileMentions(composer.projectId);
  const claudeCommands = useSlashCommands(composer.projectId, composer.agent);
  const slashCommands = useMemo(() => withAppCommands(claudeCommands), [claudeCommands]);
  const view = useConnectionView();
  const { projects } = useSidebarProjects();
  const { openAdd } = useMachines();
  const { openPreferences } = usePreferencesRoute();
  const openSpokenChat = useOpenSpokenChat();
  return (
    <>
      <BackgroundSpeech stacked always={collapsed} opener={openSpokenChat} />
      <SidebarComposer
        value={composer.value}
        onChange={composer.setValue}
        voice={voice}
        onSend={composer.send}
        onSendToWindow={composer.sendToWindow}
        online={view.online}
        busy={composer.busy}
        locked={composer.agentChoice.locked}
        projects={projects}
        projectId={composer.projectId}
        onProjectChange={composer.setProjectId}
        needsMe={composer.needsMe}
        onAttach={composer.attachments.attach}
        hasAttachments={composer.attachments.items.length > 0}
        attachmentsBlocked={composer.attachments.blocked || composer.brain.blocked}
        slashCommands={slashCommands}
        fileMentions={fileMentions}
        onDropFiles={composer.attachments.dropFiles}
        properties={<ChoicePickers state={composer.agentChoice} />}
        tray={
          <>
            <BrainDrafts draft={composer.brain} />
            <AttachmentDrafts attachments={composer.attachments} />
          </>
        }
        accessories={<BrainButton draft={composer.brain} projectId={composer.projectId} size={24} />}
      />
      <div className={styles.footerActions}>
        <IconButton icon="smartphone" label={SHELL_LABELS.pairPhone} onClick={() => openShellDialog("pair")} />
        <IconButton icon="connection" label={SHELL_LABELS.footer.manage} onClick={() => openPreferences("connection")} />
        <IconButton icon="add" label={SHELL_LABELS.footer.add} onClick={openAdd} />
        <span className={styles.footerSpacer} />
        <IconButton icon="external" label={SHELL_LABELS.footer.floating} shortcut={shortcut("floatingChat")} onClick={() => void ipc.window.openFloating().catch(() => undefined)} />
        <IconButton icon="settings" label={SHELL_LABELS.footer.settings} shortcut={shortcut("preferences")} onClick={() => openPreferences()} />
      </div>
    </>
  );
}

function ContainersSection() {
  const navigateTo = useNavigateTo();
  const containers = useSidebarContainers();
  const { openPreferences } = usePreferencesRoute();
  const createContainer = () => navigateTo("containers", { create: true });
  return (
    <SidebarSection title={SHELL_LABELS.containers} actions={<IconButton icon="add" label={SHELL_LABELS.newContainer} size={22} onClick={createContainer} />}>
      <SidebarContainers
        state={containers.state}
        items={containers.items}
        selected={containers.selected}
        labels={SHELL_LABELS.containerStates}
        onOpen={(name) => navigateTo("containers", undefined, encodeURIComponent(name))}
        onOpenRequest={() => navigateTo("containers")}
        onStart={containers.start}
        onStop={containers.stop}
        onCreate={createContainer}
        onSetUp={() => openPreferences("containers")}
        onOpenHost={() => navigateTo("containers")}
      />
    </SidebarSection>
  );
}

export function ShellSidebar({ collapsed }: ShellSidebarProps) {
  const navigateTo = useNavigateTo();
  const shortcut = useShortcutKeys();
  const host = useHostRuntime();
  const sandboxUi = useSandboxUi();
  const current = pageKeyOf(useLocation().pathname);
  const sidebar = useSidebarProjects();
  const processesCount = useProcessesCount();
  const { unreadCount } = useInboxCounts();
  const setComposerProject = useComposerProject((store) => store.setProjectId);
  const openProject = (id: string) => {
    setComposerProject(id);
    navigateTo("projects", { projectId: id }, id);
  };
  const newConversation = (id: string | null) => {
    setComposerProject(id);
    navigateTo("agents", id ? { new: true, projectId: id } : { new: true });
  };
  const createProject = () => navigateTo("projects", { create: true });
  const openRun = (runId: string) => navigateTo("agents", { runId });
  const verdicts = useSidebarVerdicts(sidebar.items, openRun, sidebar.recent);
  const counts: Partial<Record<PageId, number | null>> = {
    inbox: unreadCount,
    agents: sidebar.agentsCount,
    verdicts: verdicts.activeCount,
    processes: processesCount,
  };
  const projectMenu = useProjectMenu({
    projects: sidebar.projects,
    online: sidebar.online,
    onOpen: openProject,
    onNewConversation: newConversation,
    onVerdict: verdicts.forRunning,
    runningIn: verdicts.runningIn,
  });
  return (
    <Sidebar header={<SidebarHeader collapsed={collapsed} />} footer={<SidebarFooter collapsed={collapsed} />}>
      <SidebarNav>
        {pagesBySection(host, sandboxUi).map((group) => {
          const rows = group.pages.map((page) => (
            <SidebarNavRow
              key={page.id}
              label={page.title}
              icon={page.icon}
              href={`#${ROUTE.page(page.id)}`}
              selected={page.id === current}
              count={counts[page.id] ?? null}
              onClick={(event) => {
                event.preventDefault();
                navigateTo(page.id);
              }}
            />
          ));
          // The sandbox pages need no heading: the workspace switcher above already names the machine.
          return group.section === "sandbox" ? (
            <Fragment key={group.section}>{rows}</Fragment>
          ) : (
            <SidebarSection key={group.section} title={SHELL_LABELS.sections[group.section]}>
              {rows}
            </SidebarSection>
          );
        })}
      </SidebarNav>
      <SidebarSection
        title={SHELL_LABELS.chats}
        redact
        actions={
          <>
            <IconButton icon="list" label={SHELL_LABELS.allChats} shortcut={shortcut("goChats")} size={22} onClick={() => navigateTo("chats")} />
            <IconButton icon="compose" label={SHELL_LABELS.newChat} shortcut={shortcut("newConversation")} size={22} disabled={!sidebar.online} onClick={() => newConversation(null)} />
          </>
        }
      >
        <SidebarRunList
          runs={sidebar.recent}
          emptyLabel={SHELL_LABELS.chatStates.empty}
          onOpenRun={openRun}
          onSelectRun={verdicts.selection.select}
          onRunMenu={verdicts.runMenu.openFor}
          checked={verdicts.selection.checked}
        />
      </SidebarSection>
      <SidebarSection
        title={SHELL_LABELS.projects}
        redact
        actions={<IconButton icon="add" label={SHELL_LABELS.newProject} size={22} disabled={!sidebar.online} onClick={createProject} />}
      >
        <SidebarProjects
          state={sidebar.state}
          items={sidebar.items}
          labels={SHELL_LABELS.projectStates}
          onOpenProject={openProject}
          onNewConversation={newConversation}
          onOpenRun={openRun}
          onCreateProject={createProject}
          onProjectMenu={projectMenu.openFor}
          onSelectRun={verdicts.selection.select}
          onRunMenu={verdicts.runMenu.openFor}
          checkedRuns={verdicts.selection.checked}
        />
        <ActionMenu anchor={verdicts.runMenu.anchor} sections={verdicts.runMenu.sections} onClose={verdicts.runMenu.close} ariaLabel={verdicts.runMenu.ariaLabel} />
        <ActionMenu anchor={projectMenu.anchor} sections={projectMenu.sections} onClose={projectMenu.close} ariaLabel={projectMenu.ariaLabel} />
        {projectMenu.target ? (
          <>
            <RenameProjectDialog open={projectMenu.renameOpen} project={projectMenu.target} onRenamed={() => {}} onClose={projectMenu.closeRename} />
            <ProjectColorDialog open={projectMenu.colorOpen} project={projectMenu.target} onClose={projectMenu.closeColor} />
          </>
        ) : null}
        <RemoveProjectDialog
          prompt={projectMenu.removal.prompt}
          open={projectMenu.removal.open}
          onConfirm={() => void projectMenu.removal.confirm()}
          onClose={projectMenu.removal.cancel}
        />
      </SidebarSection>
      {sandboxUi ? <ContainersSection /> : null}
      <SidebarSelectionBar
        summary={verdicts.selection.summary}
        label={SELECTION_LABELS.label}
        actionLabel={SELECTION_LABELS.createVerdict}
        actionIcon={VERDICT_ICON}
        onAction={verdicts.selection.createVerdict}
        clearLabel={SELECTION_LABELS.clear}
        onClear={verdicts.selection.clear}
      />
    </Sidebar>
  );
}
