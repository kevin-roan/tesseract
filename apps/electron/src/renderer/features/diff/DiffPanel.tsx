import { useEffect, useRef } from "react";
import { EmptyState } from "../../components/EmptyState";
import { IconButton } from "../../components/IconButton";
import { SplitDiff } from "../../components/SplitDiff";
import { Text } from "../../components/Text";
import { useProjectDiff } from "./hooks/use-project-diff";
import { DIFF_LABELS } from "./labels";
import { fileCode, splitPath } from "./split";
import type { DiffFile } from "./types";
import styles from "./DiffPanel.module.css";

export interface DiffPanelProps {
  projectId: string;
  /** Show only this chat's changes instead of the whole project's. */
  runId?: string;
  onClose(): void;
}

function Counts({ added, removed }: { added: number; removed: number }) {
  return (
    <span className={styles.counts}>
      <span className={styles.added}>{DIFF_LABELS.added(added)}</span>
      <span className={styles.removed}>{DIFF_LABELS.removed(removed)}</span>
    </span>
  );
}

function FileRow({ file, selected, onSelect }: { file: DiffFile; selected: boolean; onSelect(path: string): void }) {
  const { directory, name } = splitPath(file.path);
  return (
    <button type="button" className={styles.file} aria-current={selected || undefined} title={file.path} onClick={() => onSelect(file.path)}>
      <span className={styles.code} data-kind={file.kind}>
        {fileCode(file)}
      </span>
      <span className={styles.fileName}>{name}</span>
      <span className={styles.fileDir}>{directory}</span>
    </button>
  );
}

export function DiffPanel({ projectId, runId, onClose }: DiffPanelProps) {
  const diff = useProjectDiff(projectId, runId);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);

  const body = () => {
    if (diff.error) return <EmptyState icon="error" title={DIFF_LABELS.failed} message={diff.error} actionLabel={DIFF_LABELS.refresh} onAction={diff.refresh} />;
    if (!diff.files) return <EmptyState loading title={DIFF_LABELS.loading} />;
    if (!diff.file) return <EmptyState icon="success" title={DIFF_LABELS.clean} message={DIFF_LABELS.cleanMessage} />;
    const file = diff.file;
    return (
      <div className={styles.split}>
        <nav className={styles.files} aria-label={DIFF_LABELS.files}>
          {diff.files.map((entry) => (
            <FileRow key={entry.path} file={entry} selected={entry === file} onSelect={diff.select} />
          ))}
        </nav>
        <div key={file.path} className={styles.viewer}>
          <div className={styles.fileHeader}>
            <span className={styles.code} data-kind={file.kind}>
              {fileCode(file)}
            </span>
            <span className={styles.path}>{file.path}</span>
            {file.oldPath ? (
              <Text variant="caption" color="text-tertiary">
                {DIFF_LABELS.renamedFrom(file.oldPath)}
              </Text>
            ) : null}
            <Counts added={file.added} removed={file.removed} />
          </div>
          {diff.rows.length > 0 ? (
            <SplitDiff rows={diff.rows} label={DIFF_LABELS.lines} />
          ) : (
            <Text variant="body" color="text-secondary" center className={styles.note}>
              {file.binary ? DIFF_LABELS.binary : DIFF_LABELS.noContent}
            </Text>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={root}
      className={styles.panel}
      tabIndex={-1}
      data-pane-focus=""
      role="region"
      aria-label={DIFF_LABELS.title}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className={styles.header}>
        <Text variant="label">{DIFF_LABELS.title}</Text>
        {diff.files && diff.files.length > 0 ? (
          <>
            <Text variant="caption" color="text-secondary">
              {DIFF_LABELS.fileCount(diff.files.length)}
            </Text>
            <Counts added={diff.totals.added} removed={diff.totals.removed} />
          </>
        ) : null}
        {diff.truncated ? (
          <Text variant="caption" color="warning" className={styles.truncated}>
            {DIFF_LABELS.truncated}
          </Text>
        ) : null}
        <IconButton className={styles.refresh} icon="refresh" label={DIFF_LABELS.refresh} size={24} disabled={diff.refreshing} onClick={diff.refresh} />
      </div>
      <div className={styles.body}>{body()}</div>
    </div>
  );
}
