import { KanbanIcon } from "phosphor-react-native";

import ListSection from "@/components/ui/list-section";
import Row from "@/components/ui/row";

import { useIssuesEntry } from "../../hooks/use-issues-entry";
import { ISSUES_COPY } from "../../utils/content";

export type IssuesEntryProps = {
  projectId: string;
};

const IssuesEntry = ({ projectId }: IssuesEntryProps) => {
  const entry = useIssuesEntry(projectId);
  return (
    <ListSection>
      <Row
        title={ISSUES_COPY.entry}
        subtitle={ISSUES_COPY.entryDetail(entry.openCount)}
        icon={KanbanIcon}
        value={entry.openCount > 0 ? String(entry.openCount) : undefined}
        chevron
        onPress={entry.open}
        testID="project-issues"
      />
    </ListSection>
  );
};

export default IssuesEntry;
