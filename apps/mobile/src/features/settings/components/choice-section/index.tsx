import ListSection, { type ListSectionProps } from "@/components/ui/list-section";
import Row from "@/components/ui/row";

import type { ChoiceRow } from "../../types";

export type ChoiceSectionProps = Omit<ListSectionProps, "children"> & {
  rows: readonly ChoiceRow[];
  onSelect: (id: string) => void;
  rowTestID: string;
};

const ChoiceSection = ({ rows, onSelect, rowTestID, ...section }: ChoiceSectionProps) => (
  <ListSection {...section}>
    {rows.map((row) => (
      <Row
        key={row.id}
        icon={row.icon}
        title={row.label}
        subtitle={row.detail}
        subtitleLines={3}
        value={row.value}
        checked={row.selected}
        disabled={row.disabled}
        onPress={() => onSelect(row.id)}
        testID={`${rowTestID}-${row.id}`}
      />
    ))}
  </ListSection>
);

export default ChoiceSection;
