import { FolderSimpleIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import { SkeletonRows } from "@/components/ui/skeleton";
import ChoiceTabs from "@/features/sandbox/components/choice-tabs";

import type { useProjectFilesScreen } from "../../hooks/use-project-files-screen";
import { PROJECT_FILES_COPY } from "../../utils/project-files";
import ProjectFileRow from "../project-file-row";
import TaildropSheet from "../taildrop-sheet";

export type ProjectFilesListProps = {
  screen: ReturnType<typeof useProjectFilesScreen>;
};

const ProjectFilesList = ({ screen }: ProjectFilesListProps) => (
  <>
    <ChoiceTabs options={screen.crumbs} selectedId={screen.path} onSelect={screen.open} />
    {screen.downloadError ? <Notice tone="danger" message={screen.downloadError} /> : null}
    {screen.sendFailure ? <Notice tone="danger" message={screen.sendFailure} /> : null}
    {screen.sentMessage ? <Notice tone="success" message={screen.sentMessage} /> : null}
    {screen.loading ? (
      <SkeletonRows count={6} />
    ) : screen.error ? (
      <EmptyState
        icon={FolderSimpleIcon}
        title={PROJECT_FILES_COPY.failedTitle}
        message={screen.error}
        actionLabel={PROJECT_FILES_COPY.retry}
        onAction={screen.retry}
      />
    ) : screen.entries.length === 0 ? (
      <EmptyState icon={FolderSimpleIcon} title={PROJECT_FILES_COPY.empty} />
    ) : (
      <ListSection variant="plain" title={screen.summary} testID="project-files">
        {screen.truncated ? <Notice message={PROJECT_FILES_COPY.truncated} /> : null}
        {screen.entries.map((file) => (
          <ProjectFileRow
            key={file.path}
            file={file}
            local={screen.localStatus(file)}
            onOpen={() => (file.kind === "dir" ? screen.open(file.path) : screen.openFile(file.path))}
            onDownload={() => screen.download(file)}
            onShare={() => screen.share(file)}
            onTaildrop={screen.taildropAvailable ? () => screen.openTaildrop(file) : undefined}
          />
        ))}
      </ListSection>
    )}
    <TaildropSheet
      fileName={screen.sharing?.name ?? null}
      targets={screen.targets}
      loading={screen.targetsLoading}
      sendingTargetId={screen.sendingTargetId}
      error={screen.sendError}
      onSelect={screen.sendTo}
      onClose={screen.closeTaildrop}
    />
  </>
);

export default ProjectFilesList;
