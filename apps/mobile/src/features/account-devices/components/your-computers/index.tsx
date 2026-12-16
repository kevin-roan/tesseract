import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";

import type { YourComputersState } from "../../hooks/use-your-computers";
import { COMPUTERS_COPY } from "../../utils/content";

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
        <Row
          key={row.id}
          icon={row.icon}
          title={row.title}
          subtitle={row.error ?? row.subtitle}
          subtitleLines={row.error ? 3 : 1}
          value={row.actionLabel ?? undefined}
          loading={row.status === "claiming"}
          disabled={!row.actionLabel}
          onPress={row.actionLabel ? () => computers.press(row) : undefined}
          accessibilityLabel={[row.title, row.error ?? row.subtitle, row.actionLabel].filter(Boolean).join(", ")}
          testID={`${testID}-${row.id}`}
        />
      ))}
    </ListSection>
  </>
);

export default YourComputers;
