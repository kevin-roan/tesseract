import Row from "@/components/ui/row";

import type { ComputerRow } from "../../utils/view";

export type ComputerListRowProps = { row: ComputerRow; onPress: (row: ComputerRow) => void; testID?: string };

const ComputerListRow = ({ row, onPress, testID }: ComputerListRowProps) => (
  <Row
    icon={row.icon}
    title={row.title}
    subtitle={row.error ?? row.subtitle}
    subtitleLines={row.error ? 3 : 1}
    value={row.actionLabel ?? undefined}
    loading={row.status === "claiming"}
    disabled={!row.actionLabel}
    onPress={row.actionLabel ? () => onPress(row) : undefined}
    accessibilityLabel={[row.title, row.error ?? row.subtitle, row.actionLabel].filter(Boolean).join(", ")}
    testID={testID}
  />
);

export default ComputerListRow;
