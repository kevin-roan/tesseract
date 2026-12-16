import { UserCircleIcon } from "phosphor-react-native";

import ListSection from "@/components/ui/list-section";
import Row from "@/components/ui/row";

import type { ClaudeAccountRowView } from "../../utils/accounts";

export type ClaudeAccountListProps = {
  rows: ClaudeAccountRowView[];
  onSelect: (id: string) => void;
  title?: string;
  footnote?: string;
};

const ClaudeAccountList = ({ rows, onSelect, title, footnote }: ClaudeAccountListProps) => (
  <ListSection title={title} footnote={footnote} testID="claude-accounts">
    {rows.map((row) => (
      <Row
        key={row.id}
        icon={UserCircleIcon}
        title={row.label}
        subtitle={row.detail}
        subtitleLines={2}
        value={row.value}
        checked={row.selected}
        disabled={row.disabled}
        onPress={() => onSelect(row.id)}
        testID={`claude-account-${row.id}`}
      />
    ))}
  </ListSection>
);

export default ClaudeAccountList;
