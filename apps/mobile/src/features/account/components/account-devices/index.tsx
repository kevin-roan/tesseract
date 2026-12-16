import ListSection from "@/components/ui/list-section";
import Row from "@/components/ui/row";

import type { useAccountScreen } from "../../hooks/use-account-screen";
import { ACCOUNT_COPY } from "../../utils/content";

export type AccountDevicesProps = { devices: ReturnType<typeof useAccountScreen>["devices"] };

const AccountDevices = ({ devices }: AccountDevicesProps) => (
  <ListSection
    title={ACCOUNT_COPY.devicesTitle}
    actionLabel={ACCOUNT_COPY.refresh}
    onAction={devices.retry}
    loading={devices.loading}
    empty={devices.error ? undefined : ACCOUNT_COPY.devicesEmpty}
    testID="account-devices"
  >
    {devices.rows.map((row) => (
      <Row
        key={row.id}
        icon={row.icon}
        title={row.label}
        subtitle={row.detail}
        value={ACCOUNT_COPY.removeDevice}
        loading={devices.removing === row.id}
        onPress={() => void devices.remove(row)}
        accessibilityLabel={`${ACCOUNT_COPY.removeDevice} ${row.label}, ${row.detail}`}
        testID={`account-device-${row.id}`}
      />
    ))}
  </ListSection>
);

export default AccountDevices;
