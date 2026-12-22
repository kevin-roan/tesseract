import { ActionButton } from "../../components/ActionButton";
import { useRemoteDesktop } from "../../features/remote-desktop/hooks/use-remote-desktop";
import { SHARING_LABELS as L } from "../../features/remote-desktop/labels";
import styles from "./SharingBanner.module.css";

export function SharingBanner() {
  const { state, revokeControl, stopSharing } = useRemoteDesktop();
  const viewers = state?.viewers ?? [];
  if (viewers.length === 0) return null;
  return (
    <div className={styles.banner} role="alert" aria-label={L.region}>
      <ul className={styles.viewers}>
        {viewers.map((viewer) => (
          <li key={viewer.viewerId} className={styles.viewer}>
            <span className={styles.name}>{(viewer.control ? L.controlling : L.viewing)(viewer.deviceName, viewer.sourceName)}</span>
            {viewer.control ? <ActionButton size="sm" label={L.revoke} aria-label={L.revokeFrom(viewer.deviceName)} onClick={() => revokeControl(viewer.viewerId)} /> : null}
          </li>
        ))}
      </ul>
      <ActionButton size="sm" variant="destructive" label={L.stop} onClick={stopSharing} />
    </div>
  );
}
