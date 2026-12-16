import { View } from "react-native";
import type { Project } from "@tesseract/protocol";

import Chip from "@/components/ui/chip";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Text from "@/components/ui/text";
import ProjectClaudeAccount from "@/features/claude-account/components/project-claude-account";
import HostProjectAccount from "@/features/host-shell/components/host-project-account";
import HostProjectSection from "@/features/host-shell/components/host-project-section";
import { useHostProject } from "@/features/host-shell/hooks/use-host-project";
import { RECENT_CHATS_LIMIT } from "@/features/chats/utils/constants";
import IssuesEntry from "@/features/issues/components/issues-entry";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { ProjectDetailState } from "../../hooks/use-project-detail";
import { GIT_PREVIEW } from "../../utils/constants";
import { PROJECT_COPY } from "../../utils/project-content";
import GitCard from "../git-card";
import ProjectChats from "../project-chats";
import WebLinkCard from "../web-link-card";
import createStyles from "./styles";

export type ProjectOverviewProps = {
  detail: ProjectDetailState;
  project: Project;
};

const ProjectOverview = ({ detail, project }: ProjectOverviewProps) => {
  const { styles } = useThemeStyles(createStyles);
  const hostProject = useHostProject(project.id, !detail.onHost);

  return (
    <>
      {detail.hostNotice ? (
        <Text variant="bodySmall" color="textSecondary" testID="project-host-notice">
          {detail.hostNotice}
        </Text>
      ) : null}
      <View style={styles.chips} accessibilityLabel={PROJECT_COPY.chips} testID="project-chips">
        {detail.chips.map(({ id, ...chip }) => (
          <Chip key={id} {...chip} />
        ))}
      </View>
      <IssuesEntry projectId={project.id} />
      <HostProjectSection state={hostProject} />
      {hostProject.kind === "ready" ? <HostProjectAccount workspaceId={hostProject.workspaceId} projectId={project.id} /> : null}
      {project.git ? (
        <ListSection title={PROJECT_COPY.sections.git} variant="plain">
          <GitCard summary={project.git} details={detail.git} fileLimit={GIT_PREVIEW.files} commitLimit={GIT_PREVIEW.commits} />
        </ListSection>
      ) : null}
      <ProjectChats chats={detail.chats} limit={RECENT_CHATS_LIMIT} />
      {detail.claudeAccount.visible ? <ProjectClaudeAccount state={detail.claudeAccount} /> : null}
      {detail.sites.length > 0 ? (
        <ListSection title={PROJECT_COPY.sections.sites} variant="plain" testID="project-sites">
          {detail.siteError ? <Notice tone="danger" message={detail.siteError} /> : null}
          {detail.sites.map((site) => (
            <WebLinkCard key={site.port} site={site} onOpen={detail.openSite} />
          ))}
        </ListSection>
      ) : null}
    </>
  );
};

export default ProjectOverview;
