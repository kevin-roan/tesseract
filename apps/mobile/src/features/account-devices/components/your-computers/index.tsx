import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";

import type { YourComputersState } from "../../hooks/use-your-computers";
import { COMPUTERS_COPY } from "../../utils/content";
import ComputerListRow from "../computer-list-row";

export type YourComputersProps = { computers: YourComputersState; testID?: string };

const YourComputers = ({ computers, testID = "your-computers" }: YourComputersProps) => (
  <>
    {computers.error ? <Notice tone="danger" message={computers.error} /> : null}
    <ListSection
      title={COMPUTERS_COPY.title}
      actionLabel={computers.running ? COMPUTERS_COPY.refresh : undefined}
      onAction={computers.refresh}
      footnote={computers.rows.length === 0 ? COMPUTERS_COPY.lookingHint : undefined}
      loading={computers.loading}
      empty={computers.running ? COMPUTERS_COPY.looking : COMPUTERS_COPY.waitingForNetwork}
      testID={testID}
    >
      {computers.rows.map((row) => (
        <ComputerListRow key={row.id} row={row} onPress={computers.press} testID={`${testID}-${row.id}`} />
      ))}
    </ListSection>
  </>
);

export default YourComputers;
