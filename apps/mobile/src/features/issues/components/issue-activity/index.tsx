import type { IssueComment as IssueCommentData } from "@tesseract/protocol";

import ListSection from "@/components/ui/list-section";

import { ISSUE_DETAIL_COPY } from "../../utils/content";
import IssueComment from "../issue-comment";

export type IssueActivityProps = {
  comments: readonly IssueCommentData[] | null;
  loading: boolean;
  onOpenRun?: (runId: string) => void;
};

const IssueActivity = ({ comments, loading, onOpenRun }: IssueActivityProps) => (
  <ListSection variant="plain"
    title={ISSUE_DETAIL_COPY.activity}
    loading={loading && comments === null}
    empty={ISSUE_DETAIL_COPY.noActivity}
    testID="issue-activity"
  >
    {(comments ?? []).map((comment) => (
      <IssueComment key={comment.id} comment={comment} onOpenRun={onOpenRun} />
    ))}
  </ListSection>
);

export default IssueActivity;
