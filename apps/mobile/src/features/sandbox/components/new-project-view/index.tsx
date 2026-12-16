import Badge from "@/components/ui/badge";
import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";

import { useNewProject } from "../../hooks/use-new-project";
import { NEW_PROJECT_COPY } from "../../utils/new-project";
import CloneProgress from "../clone-progress";
import NewProjectFolder from "../new-project-folder";
import NewProjectForm from "../new-project-form";

const NewProjectView = () => {
  const project = useNewProject();
  const { nav, clone } = project;

  if (clone) {
    return (
      <Screen
        scroll={false}
        header={<Header title={clone.projectId} subtitle={clone.gitUrl} onBack={nav.back} accessory={<Badge {...clone.badge} inline />} />}
      >
        <CloneProgress
          lines={clone.lines}
          emptyLabel={clone.emptyLabel}
          failure={clone.failure}
          actionLabel={clone.removed ? NEW_PROJECT_COPY.startOver : NEW_PROJECT_COPY.openProject}
          onAction={clone.removed ? clone.startOver : clone.openProject}
        />
      </Screen>
    );
  }

  return project.mode === "folder" ? <NewProjectFolder project={project} /> : <NewProjectForm project={project} />;
};

export default NewProjectView;
