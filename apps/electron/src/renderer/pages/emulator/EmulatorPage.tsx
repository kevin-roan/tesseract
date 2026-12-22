import { EmptyState } from "../../components/EmptyState";
import { SegmentedControl } from "../../components/SegmentedControl";
import { useDeviceKind } from "../../features/emulator/hooks/use-device-kind";
import { EMULATOR_PAGE_LABELS } from "../../features/emulator/labels";
import { useHostGate } from "../../features/host-shell/hooks/use-host-gate";
import { usePageHeader } from "../../shell/header-store";
import { DevicePanel } from "./DevicePanel";
import styles from "./EmulatorPage.module.css";

export default function EmulatorPage() {
  const host = useHostGate();
  const kinds = useDeviceKind();
  usePageHeader({ title: EMULATOR_PAGE_LABELS.title });
  const { gate } = host;
  return (
    <div className={styles.page}>
      {gate ? (
        <EmptyState
          icon={gate.icon}
          loading={gate.loading}
          title={gate.title}
          message={gate.message}
          actionLabel={gate.actionLabel ?? undefined}
          onAction={gate.action ? host.onAction : undefined}
          secondaryLabel={gate.secondaryLabel ?? undefined}
          onSecondary={gate.secondary ? host.onSecondary : undefined}
        />
      ) : (
        <>
          {kinds.switchable ? (
            <div className={styles.kinds}>
              <SegmentedControl options={kinds.options} value={kinds.kind.id} onChange={kinds.select} ariaLabel={EMULATOR_PAGE_LABELS.kinds} />
            </div>
          ) : null}
          {kinds.panels.map((kind) => (
            <DevicePanel key={kind.id} kind={kind} active={kind.id === kinds.kind.id} />
          ))}
        </>
      )}
    </div>
  );
}
