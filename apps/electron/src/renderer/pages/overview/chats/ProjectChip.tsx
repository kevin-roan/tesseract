import { ProjectLogo } from "../../../components/ProjectLogo";
import { Text } from "../../../components/Text";
import type { ChatProject } from "../../../features/overview/chats-types";
import { tintStyle } from "../../../features/agents/tints";
import { cx } from "../../../lib/cx";
import styles from "./Chats.module.css";

export interface ProjectChipProps {
  project: ChatProject;
  className?: string;
}

export function ProjectChip({ project, className }: ProjectChipProps) {
  const tinted = project.tint !== null || Boolean(project.color);
  return (
    <span className={cx(styles.projectChip, className)} style={tintStyle(project.tint, project.color)} data-tinted={tinted ? "" : undefined}>
      <ProjectLogo slug={project.logo} className={styles.projectLogo} />
      <Text variant="caption" color="text-secondary" redact className={styles.projectName}>
        {project.name}
      </Text>
    </span>
  );
}

export interface ProjectMarkProps {
  project: ChatProject | null;
  className?: string;
}

export function ProjectMark({ project, className }: ProjectMarkProps) {
  const tinted = project?.tint != null || Boolean(project?.color);
  return (
    <span className={cx(styles.projectMark, className)} style={tintStyle(project?.tint ?? null, project?.color)} data-tinted={tinted ? "" : undefined}>
      <ProjectLogo slug={project?.logo ?? null} className={styles.projectLogo} />
    </span>
  );
}
