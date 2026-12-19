import type { CSSProperties } from "react";
import { useIncognito } from "../app/incognito";
import { EmptyState } from "../components/EmptyState";
import { IconButton } from "../components/IconButton";
import { Text } from "../components/Text";
import { useDeviceDock } from "../features/emulator/dock-store";
import { deviceKind } from "../features/emulator/devices";
import { useDeviceWindow } from "../features/emulator/hooks/use-device-window";
import { DEVICE_WINDOW_LABELS, EMULATOR_PAGE_LABELS } from "../features/emulator/labels";
import type { DeviceKindId } from "../features/emulator/types";
import { ipc } from "../lib/ipc";
import { ScreenViewport } from "../pages/emulator/ScreenViewport";
import { HostUnlock } from "../pages/shell/HostUnlock";
import styles from "./DeviceDock.module.css";

/** The device side panel on the right of the window; hidden while incognito is on. */
export function DeviceDock() {
  const kind = useDeviceDock((state) => state.kind);
  const incognito = useIncognito();
  if (!kind || incognito.on) return null;
  return <DockPanel kindId={kind} />;
}

function DockPanel({ kindId }: { kindId: DeviceKindId }) {
  const undock = useDeviceDock((state) => state.undock);
  const device = useDeviceWindow(deviceKind(kindId), { fit: false });
  const { host, view, connected, aspect } = device;
  const { gate } = host;
  return (
    <aside className={styles.dock} aria-label={DEVICE_WINDOW_LABELS.dockTitle(view.kind.label)}>
      <header className={styles.header}>
        <Text variant="label" lines={1} className={styles.title}>
          {device.title}
        </Text>
        <div className={styles.keys} role="toolbar" aria-label={EMULATOR_PAGE_LABELS.keys}>
          {device.keys.map((key) => (
            <IconButton key={key.id} icon={key.icon} label={key.label} disabled={!connected} onClick={() => view.screen.session.send(key.message)} />
          ))}
          <IconButton icon="screenshot" label={DEVICE_WINDOW_LABELS.screenshot} disabled={!connected} onClick={() => void device.screenshot()} />
          <IconButton
            icon="external"
            label={DEVICE_WINDOW_LABELS.float}
            onClick={() => {
              undock();
              void ipc.window.openDevice(kindId).catch(() => undefined);
            }}
          />
          <IconButton icon="close" label={DEVICE_WINDOW_LABELS.undock} onClick={undock} />
        </div>
      </header>
      <div className={styles.screen} style={aspect ? ({ "--device-aspect": aspect } as CSSProperties) : undefined}>
        {gate ? (
          <EmptyState
            icon={gate.icon}
            loading={gate.loading}
            title={gate.title}
            message={gate.message}
            actionLabel={gate.actionLabel ?? undefined}
            onAction={gate.action ? host.onAction : undefined}
          />
        ) : (
          <ScreenViewport screen={view.screen} overlay={view.overlay} />
        )}
      </div>
      <HostUnlock dialog={host.unlockDialog} />
    </aside>
  );
}
