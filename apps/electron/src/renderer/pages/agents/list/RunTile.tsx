import { ProjectLogo } from "../../../components/ProjectLogo";
import { runMark } from "../../../features/agents/tints";
import styles from "./ConversationList.module.css";

export interface RunTileProps {
  state: string;
  logo: string | null;
}

export function RunTile({ state, logo }: RunTileProps) {
  const mark = runMark(state);
  return (
    <span className={styles.tile} data-tone={mark.tone} data-state={state}>
      <ProjectLogo slug={logo} />
    </span>
  );
}
