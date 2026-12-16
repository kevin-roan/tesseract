import { ActionButton } from "../../../components/ActionButton";
import { Breadcrumbs } from "../../../components/Breadcrumbs";
import { Icon } from "../../../components/Icon";
import { Notice } from "../../../components/Notice";
import { Row } from "../../../components/Row";
import { Text } from "../../../components/Text";
import { useFolderBrowser } from "../../../features/projects/hooks/use-folder-browser";
import { FOLDER_LABELS } from "../../../features/projects/labels";
import { PROJECTS_ICONS } from "../../../features/projects/constants";
import styles from "./dialogs.module.css";

export interface FolderBrowserProps {
  onSelect(path: string): void;
}

export function FolderBrowser({ onSelect }: FolderBrowserProps) {
  const folders = useFolderBrowser(true);
  return (
    <div className={styles.progress}>
      <div className={styles.progressHeader}>
        <ActionButton size="sm" variant="flat" icon="back" label={FOLDER_LABELS.up} disabled={!folders.parent} onClick={() => folders.open(folders.parent)} />
        <span className={styles.progressTitle}>
          <Breadcrumbs crumbs={folders.crumbs} label={FOLDER_LABELS.trail} onSelect={folders.open} />
        </span>
        <ActionButton
          size="sm"
          variant="secondary"
          label={FOLDER_LABELS.use}
          disabled={!folders.path || !folders.parent}
          onClick={() => folders.path && onSelect(folders.path)}
        />
      </div>
      {folders.error ? <Notice tone="danger" message={folders.error} /> : null}
      <div role="list" aria-label={FOLDER_LABELS.list} className={styles.folders}>
        {folders.entries.map((entry) => (
          <Row key={entry.path} label={entry.name} onActivate={() => folders.open(entry.path)}>
            <Icon name={entry.git ? PROJECTS_ICONS.branch : PROJECTS_ICONS.folder} color="text-secondary" />
            <Text variant="body">{entry.name}</Text>
            {entry.projectId ? (
              <Text variant="caption" color="text-tertiary">
                {FOLDER_LABELS.added}
              </Text>
            ) : null}
          </Row>
        ))}
        {folders.loading || folders.entries.length > 0 || folders.error ? null : (
          <Text variant="caption" color="text-tertiary">
            {FOLDER_LABELS.empty}
          </Text>
        )}
      </div>
    </div>
  );
}
