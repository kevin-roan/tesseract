import ListSection from "@/components/ui/list-section";

import { useNearbyComputers } from "../../hooks/use-nearby-computers";
import { COMPUTERS_COPY } from "../../utils/content";
import ComputerListRow from "../computer-list-row";

export type NearbyComputersProps = { onConnected: (sandboxId: string) => void; testID?: string };

/** The computers on the user's network that this phone has not saved yet. Nothing when there are none. */
const NearbyComputers = ({ onConnected, testID = "nearby-computers" }: NearbyComputersProps) => {
  const { visible, loading, rows, press } = useNearbyComputers(onConnected);
  if (!visible) return null;
  return (
    <ListSection title={COMPUTERS_COPY.nearbyTitle} loading={loading} variant="plain" testID={testID}>
      {rows.map((row) => (
        <ComputerListRow key={row.id} row={row} onPress={press} testID={`${testID}-${row.id}`} />
      ))}
    </ListSection>
  );
};

export default NearbyComputers;
