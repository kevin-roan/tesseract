import { useProjectFilesScreen } from "../../hooks/use-project-files-screen";
import ProjectFilesList from "../project-files-list";

export type ProjectFilesBrowserProps = {
  projectId: string;
};

/** The project's files inside another screen; the Files route adds its own header and pull to refresh. */
const ProjectFilesBrowser = ({ projectId }: ProjectFilesBrowserProps) => <ProjectFilesList screen={useProjectFilesScreen(projectId)} />;

export default ProjectFilesBrowser;
