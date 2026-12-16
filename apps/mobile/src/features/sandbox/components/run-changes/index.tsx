import { FlatList } from "react-native";
import { GitDiffIcon } from "phosphor-react-native";
import type { SyncFileChange } from "@tesseract/protocol";

import EmptyState from "@/components/ui/empty-state";
import { CONVERSATION_COPY } from "@/features/chat/utils/content";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import SyncFileRow from "../sync-file-row";
import createStyles from "./styles";

export type RunChangesProps = {
  changes: SyncFileChange[];
  error?: string | null;
  onRetry?: () => void;
};

const keyOf = (change: SyncFileChange) => change.path;

/** Files changed in the run's project: since its last push from the host, or uncommitted on a host machine. */
const RunChanges = ({ changes, error, onRetry }: RunChangesProps) => {
  const { styles } = useThemeStyles(createStyles);

  if (error) {
    return <EmptyState icon={GitDiffIcon} title={CONVERSATION_COPY.changesFailed} message={error} actionLabel={CONVERSATION_COPY.tryAgain} onAction={onRetry} />;
  }
  if (changes.length === 0) {
    return <EmptyState icon={GitDiffIcon} title={CONVERSATION_COPY.noChangesTitle} message={CONVERSATION_COPY.noChangesMessage} />;
  }

  return (
    <FlatList
      data={changes}
      keyExtractor={keyOf}
      renderItem={({ item }) => <SyncFileRow change={item} />}
      contentContainerStyle={styles.list}
      testID="run-changes"
    />
  );
};

export default RunChanges;
