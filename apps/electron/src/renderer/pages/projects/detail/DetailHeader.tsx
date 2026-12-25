import type { Project } from "@tesseract/protocol";
import type { ReactNode } from "react";
import { AccentPicker } from "../../../components/AccentPicker";
import { ActionButton } from "../../../components/ActionButton";
import { ActionGroup } from "../../../components/ActionGroup";
import { IconButton } from "../../../components/IconButton";
import { ProjectLogo } from "../../../components/ProjectLogo";
import { Text } from "../../../components/Text";
import { frameworkLogo, tintStyle } from "../../../features/agents/tints";
import { PROJECTS_ICONS } from "../../../features/projects/constants";
import { COLOR_LABELS, DETAIL_LABELS, HIDE_LABELS } from "../../../features/projects/labels";
import type { PropertyRowModel } from "../../../features/projects/types";
import { PropertyChips } from "./PropertyChips";
import { StorageChip } from "./StorageChip";
import styles from "./ProjectDetail.module.css";

export interface DetailHeaderProps {
  project: Project;
  title: string;
  tint: number | null;
  properties: readonly PropertyRowModel[];
  accountSlot?: ReactNode;
  colorBusy?: boolean;
  removing: boolean;
  onAsk(): void;
  onCopyPath(): void;
  onRename(): void;
  onToggleHidden(): void;
  onColorChange(color: string | null): void;
  onDelete(): void;
  onError(error: unknown): void;
  children?: ReactNode;
}

export function DetailHeader({
  project,
  title,
  tint,
  properties,
  accountSlot,
  colorBusy = false,
  removing,
  onAsk,
  onCopyPath,
  onRename,
  onToggleHidden,
  onColorChange,
  onDelete,
  onError,
  children,
}: DetailHeaderProps) {
  const hasClaudeRow = properties.some((row) => row.id === "claude");
  const markTint = tintStyle(tint, project.color);
  return (
    <section className={styles.card} aria-label={title}>
      <div className={styles.titleRow}>
        <div className={styles.titleBlock}>
          <span className={styles.mark} style={markTint} data-tinted={markTint ? "" : undefined}>
            <ProjectLogo slug={frameworkLogo(project.framework)} />
          </span>
          <Text as="h1" variant="h1" selectable className={styles.title} redact>
            {title}
          </Text>
          {project.id !== title ? (
            <Text variant="caption" color="text-tertiary" className={styles.titleId} redact>
              {project.id}
            </Text>
          ) : null}
        </div>
        <div className={styles.toolbar}>
          <ActionButton size="sm" icon={PROJECTS_ICONS.copy} label={DETAIL_LABELS.copyPath} onClick={onCopyPath} />
          <ActionButton size="sm" icon={PROJECTS_ICONS.rename} label={DETAIL_LABELS.rename} onClick={onRename} />
          <ActionButton
            size="sm"
            icon={project.hidden ? PROJECTS_ICONS.show : PROJECTS_ICONS.hide}
            label={project.hidden ? HIDE_LABELS.show : HIDE_LABELS.hide}
            onClick={onToggleHidden}
          />
          <IconButton
            icon={PROJECTS_ICONS.delete}
            label={project.runtime === "host" ? DETAIL_LABELS.unlink : DETAIL_LABELS.delete}
            destructive
            disabled={removing}
            onClick={onDelete}
          />
          <ActionButton size="sm" variant="primary" icon={PROJECTS_ICONS.agents} label={DETAIL_LABELS.askClaude} onClick={onAsk} />
        </div>
      </div>
      <div role="group" aria-label={DETAIL_LABELS.propertiesGroup} className={styles.properties} data-private-section="">
        {properties.map((row) => (
          <ActionGroup key={row.id} label={row.label} icon={row.icon}>
            {row.id === "claude" && accountSlot ? accountSlot : <PropertyChips chips={row.chips} />}
          </ActionGroup>
        ))}
        {!hasClaudeRow && accountSlot ? (
          <ActionGroup label={DETAIL_LABELS.claude} icon={PROJECTS_ICONS.agents}>
            {accountSlot}
          </ActionGroup>
        ) : null}
        <ActionGroup label={DETAIL_LABELS.storage} icon={PROJECTS_ICONS.storage}>
          <StorageChip projectId={project.id} report={onError} />
        </ActionGroup>
        <ActionGroup label={DETAIL_LABELS.color} icon={PROJECTS_ICONS.color}>
          <AccentPicker
            value={project.color ?? null}
            onChange={onColorChange}
            disabled={colorBusy}
            labels={{ group: COLOR_LABELS.group, none: COLOR_LABELS.none, custom: COLOR_LABELS.custom }}
          />
        </ActionGroup>
        <ActionGroup label={DETAIL_LABELS.location} icon={PROJECTS_ICONS.folder}>
          <Text variant="code" color="text-secondary" selectable className={styles.path} redact>
            {project.path}
          </Text>
        </ActionGroup>
      </div>
      {children ? <div className={styles.access}>{children}</div> : null}
    </section>
  );
}
