import { SparkleIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import ListSection from "@/components/ui/list-section";
import Row from "@/components/ui/row";

import type { ClaudeStatusView } from "../../utils/status";

export type ClaudeStatusCardProps = {
  view: ClaudeStatusView;
  title?: string;
};

const ClaudeStatusCard = ({ view, title }: ClaudeStatusCardProps) => (
  <ListSection title={title} testID="claude-status-rows">
    <Row icon={SparkleIcon} title={view.title} subtitle={view.subtitle} trailing={<Badge {...view.badge} />} />
    {view.rows.map(({ id, label, value }) => (
      <Row key={id} title={label} subtitle={value} subtitleLines={2} />
    ))}
  </ListSection>
);

export default ClaudeStatusCard;
