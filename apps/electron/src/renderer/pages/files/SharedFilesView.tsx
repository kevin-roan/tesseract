import { EmptyState } from "../../components/EmptyState";
import { GroupedList } from "../../components/GroupedList";
import { TintMark } from "../../components/TintMark";
import type { ProjectBadge } from "../../features/agents/tints";
import { SHARED_EMPTY_ICON } from "../../features/files/constants";
import type { FileActions } from "../../features/files/hooks/use-file-actions";
import type { ReceivedFiles } from "../../features/files/hooks/use-received-files";
import { groupMark, sharedItemKey, type EmptyCopy, type FileGroup, type SharedItem } from "../../features/files/model";
import { ArtifactRow } from "./ArtifactRow";
import { ReceivedRow } from "./ReceivedRow";

export interface SharedFilesViewProps {
  groups: FileGroup<SharedItem>[];
  empty: EmptyCopy;
  actions: FileActions;
  badges: Record<string, ProjectBadge>;
  received: ReceivedFiles;
}

export function SharedFilesView({ groups, empty, actions, received, badges }: SharedFilesViewProps) {
  if (groups.length === 0) return <EmptyState title={empty.title} message={empty.message} icon={SHARED_EMPTY_ICON} />;
  return (
    <GroupedList
      groups={groups}
      renderLeading={(group) => <TintMark {...groupMark(group.key, badges)} />}
      redactTitles
      getKey={sharedItemKey}
      renderItem={(item) =>
        item.kind === "artifact" ? <ArtifactRow artifact={item.artifact} actions={actions} /> : <ReceivedRow file={item.file} received={received} />
      }
    />
  );
}
