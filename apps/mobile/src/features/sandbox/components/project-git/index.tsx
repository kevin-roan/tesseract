import { GitBranchIcon } from "phosphor-react-native";
import type { Project } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Notice from "@/components/ui/notice";

import type { ProjectDetailState } from "../../hooks/use-project-detail";
import { GIT_COPY } from "../../utils/git-actions";
import { PROJECT_COPY } from "../../utils/project-content";
import GitCard from "../git-card";
import GitSheets from "../git-sheets";

export type ProjectGitProps = {
  detail: ProjectDetailState;
  project: Project;
};

const ProjectGit = ({ detail, project }: ProjectGitProps) =>
  project.git ? (
    <>
      {detail.gitActions.error ? <Notice tone="danger" message={detail.gitActions.error} /> : null}
      <GitCard
        summary={project.git}
        details={detail.git}
        fileLimit={detail.git?.files.length ?? 0}
        commitLimit={detail.git?.log.length ?? 0}
      />
      <Button
        label={GIT_COPY.actions}
        icon={GitBranchIcon}
        variant="secondary"
        loading={detail.gitActions.sheets.pending !== null}
        onPress={detail.gitActions.openMenu}
        stretch
        testID="project-git-actions"
      />
      <GitSheets git={detail.gitActions.sheets} testID="project" />
    </>
  ) : (
    <EmptyState compact icon={GitBranchIcon} title={PROJECT_COPY.noGit} />
  );

export default ProjectGit;
