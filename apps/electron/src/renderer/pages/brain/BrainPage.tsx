import { EmptyState } from "../../components/EmptyState";
import { BRAIN_ICON, BRAIN_NEW_SUBROUTE } from "../../features/brain/constants";
import { useBrainContexts } from "../../features/brain/hooks/use-brain-contexts";
import { useBrainRoute } from "../../features/brain/hooks/use-brain-page";
import { BRAIN_LABELS as L } from "../../features/brain/labels";
import { BrainDetail } from "./BrainDetail";
import { BrainList } from "./BrainList";
import { NewContext } from "./NewContext";
import styles from "./Brain.module.css";

export default function BrainPage() {
  const route = useBrainRoute();
  const { outdated, refresh } = useBrainContexts();
  if (outdated) {
    return (
      <div className={styles.state}>
        <EmptyState title={L.outdatedTitle} message={L.outdatedMessage} icon={BRAIN_ICON} actionLabel={L.retry} onAction={refresh} />
      </div>
    );
  }
  if (route === null) return <BrainList />;
  return route === BRAIN_NEW_SUBROUTE ? <NewContext /> : <BrainDetail key={route} id={route} />;
}
