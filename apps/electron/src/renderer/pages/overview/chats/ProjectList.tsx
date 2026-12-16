import { KeyedList } from "../../../components/KeyedList";
import type { OverviewChatsModel, ProjectRowItem } from "../../../features/overview/chats-types";
import { CHATS_LABELS as L } from "../../../features/overview/labels";
import { ProjectRow } from "./ProjectRow";
import { useRowNavigation } from "./use-row-navigation";
import styles from "./Chats.module.css";

export interface ProjectListProps {
  projects: readonly ProjectRowItem[];
  model: Pick<OverviewChatsModel, "openProject" | "showProjectChats">;
}

const keyOf = (item: ProjectRowItem) => item.key;

export function ProjectList({ projects, model }: ProjectListProps) {
  const onKeyDown = useRowNavigation();
  return (
    <div className={styles.groups} onKeyDown={onKeyDown}>
      <KeyedList
        items={projects}
        getKey={keyOf}
        label={L.projectList}
        className={styles.rows}
        renderItem={(item) => <ProjectRow item={item} onOpen={model.openProject} onShowChats={model.showProjectChats} />}
      />
    </div>
  );
}
