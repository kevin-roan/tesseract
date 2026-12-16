import { PlusIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";

import { useProjectIssuesScreen } from "../../hooks/use-project-issues-screen";
import { ISSUES_COPY } from "../../utils/content";
import IssuesList from "../issues-list";

export type IssuesBoardProps = {
  projectId: string;
};

/** A project's issues inside another screen. */
const IssuesBoard = ({ projectId }: IssuesBoardProps) => {
  const screen = useProjectIssuesScreen(projectId);
  return (
    <>
      {screen.total > 0 ? <Button label={ISSUES_COPY.newIssue} icon={PlusIcon} variant="secondary" size="sm" onPress={screen.newIssue} /> : null}
      <IssuesList screen={screen} />
    </>
  );
};

export default IssuesBoard;
