import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";

import type { ProjectDetailState } from "../../hooks/use-project-detail";
import { PROJECT_COPY } from "../../utils/project-content";
import ArtifactCard from "../artifact-card";
import BuildCard from "../build-card";
import BuildTargetCard from "../build-target-card";

export type ProjectBuildsProps = {
  detail: ProjectDetailState;
  projectName: string;
};

const ProjectBuilds = ({ detail, projectName }: ProjectBuildsProps) => (
  <>
    <ListSection title={PROJECT_COPY.sections.build} variant="plain" empty={PROJECT_COPY.empty.build}>
      {detail.targets.map((option) => (
        <BuildTargetCard
          key={option.target}
          option={option}
          onBuild={(profile) => detail.build(option.target, profile)}
          building={detail.buildingTarget === option.target}
        />
      ))}
    </ListSection>
    {detail.builds.length > 0 ? (
      <ListSection title={PROJECT_COPY.sections.builds} variant="plain">
        {detail.builds.map((build) => (
          <BuildCard key={build.id} build={build} projectName={projectName} onPress={() => detail.nav.build(build.id)} />
        ))}
      </ListSection>
    ) : null}
    {detail.downloads.error ? <Notice tone="danger" message={detail.downloads.error} /> : null}
    <ListSection title={PROJECT_COPY.sections.artifacts} variant="plain" empty={PROJECT_COPY.empty.artifacts}>
      {detail.artifacts.map((artifact) => (
        <ArtifactCard
          key={artifact.id}
          artifact={artifact}
          onDownload={() => detail.downloads.download(artifact.id)}
          downloading={detail.downloads.pendingId === artifact.id}
        />
      ))}
    </ListSection>
  </>
);

export default ProjectBuilds;
