import { FolderSimpleIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Badge from "@/components/ui/badge";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Screen from "@/components/ui/screen";
import ProjectFilesBrowser from "@/features/files/components/project-files-browser";
import IssuesBoard from "@/features/issues/components/issues-board";
import StorageSheet from "@/features/storage/components/storage-sheet";
import RuntimeSwitch from "@/features/machines/components/runtime-switch";
import { useProjectRuntime } from "@/features/machines/hooks/use-project-runtime";

import { useProjectDetail } from "../../hooks/use-project-detail";
import { useProjectTab } from "../../hooks/use-project-tab";
import { PROJECT_COPY } from "../../utils/project-content";
import OptionMenu from "../option-menu";
import ProjectBuilds from "../project-builds";
import ProjectChats from "../project-chats";
import ProjectGit from "../project-git";
import ProjectOverview from "../project-overview";
import ProjectRun from "../project-run";
import RenameProjectSheet from "../rename-project-sheet";
import SyncSection from "../sync-section";

export type ProjectDetailViewProps = {
  projectId: string;
  processId: string | null;
};

const ProjectDetailView = ({ projectId, processId }: ProjectDetailViewProps) => {
  const detail = useProjectDetail(projectId, processId);
  const runtime = useProjectRuntime(projectId);
  const { tab, select, options } = useProjectTab(detail.onHost, processId ? "run" : "overview");
  const { project } = detail;

  if (!project) {
    return (
      <Screen header={<Header title={PROJECT_COPY.title} onBack={detail.nav.back} />}>
        {detail.error ? (
          <EmptyState
            icon={FolderSimpleIcon}
            title={PROJECT_COPY.failedTitle}
            message={detail.error}
            actionLabel={PROJECT_COPY.retry}
            onAction={detail.retry}
          />
        ) : (
          <EmptyState loading title={PROJECT_COPY.loading} />
        )}
      </Screen>
    );
  }

  return (
    <Screen
      refreshing={detail.refreshing}
      onRefresh={detail.refresh}
      header={
        <Header
          title={project.name}
          subtitle={detail.subtitle}
          accessory={detail.runtimeBadge ? <Badge {...detail.runtimeBadge} inline /> : undefined}
          onBack={detail.nav.back}
          actions={detail.headerActions}
        />
      }
    >
      <RuntimeSwitch runtime={runtime} testID="project-runtime-switch" />
      <PillTabs options={options} value={tab} onChange={select} testID="project-tabs" />
      {detail.actionError ? <Notice tone="danger" message={detail.actionError} /> : null}

      {tab === "overview" ? <ProjectOverview detail={detail} project={project} /> : null}
      {tab === "chats" ? <ProjectChats chats={detail.chats} /> : null}
      {tab === "issues" ? <IssuesBoard projectId={project.id} /> : null}
      {tab === "run" ? <ProjectRun detail={detail} /> : null}
      {tab === "builds" ? <ProjectBuilds detail={detail} projectName={project.name} /> : null}
      {tab === "git" ? <ProjectGit detail={detail} project={project} /> : null}
      {tab === "files" ? <ProjectFilesBrowser projectId={project.id} /> : null}
      {tab === "sync" ? <SyncSection sync={detail.sync} /> : null}

      <OptionMenu testID="project-actions-menu" {...detail.actionsMenu} />
      <RenameProjectSheet state={detail.renameSheet} />
      <StorageSheet state={detail.storage} />
    </Screen>
  );
};

export default ProjectDetailView;
