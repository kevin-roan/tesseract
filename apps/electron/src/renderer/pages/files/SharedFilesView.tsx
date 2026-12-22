import { EmptyState } from "../../components/EmptyState";
import { GroupedList } from "../../components/GroupedList";
import { BAND_ICON, SHARED_EMPTY_ICON } from "../../features/files/constants";
import type { FileActions } from "../../features/files/hooks/use-file-actions";
import type { ReceivedFiles } from "../../features/files/hooks/use-received-files";
import { sharedItemKey, type EmptyCopy, type FileGroup, type SharedItem } from "../../features/files/model";
import { ArtifactRow } from "./ArtifactRow";
import { ReceivedRow } from "./ReceivedRow";

export interface SharedFilesViewProps {
  groups: FileGroup<SharedItem>[];
  empty: EmptyCopy;
  actions: FileActions;
  received: ReceivedFiles;
}

export function SharedFilesView({ groups, empty, actions, received }: SharedFilesViewProps) {
  if (groups.length === 0) return <EmptyState title={empty.title} message={empty.message} icon={SHARED_EMPTY_ICON} />;
  return (
    <GroupedList
      groups={groups}
      icon={BAND_ICON}
      redactTitles
      getKey={sharedItemKey}
      renderItem={(item) =>
        item.kind === "artifact" ? <ArtifactRow artifact={item.artifact} actions={actions} /> : <ReceivedRow file={item.file} received={received} />
      }
    />
  );
}
