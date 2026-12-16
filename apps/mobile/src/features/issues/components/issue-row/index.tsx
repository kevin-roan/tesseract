import { View } from "react-native";
import type { Issue } from "@tesseract/protocol";

import Chip from "@/components/ui/chip";
import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { MaxFontSizeMultiplier } from "@/theme";

import { ISSUE_ASSIGNEE_LABELS, ISSUE_PRIORITY_LABELS, ISSUE_STATUS_LABELS, ISSUES_COPY } from "../../utils/content";
import { assigneeChoice, isClosedStatus, isIssueRunning, issueIdentifier } from "../../utils/issues";
import IssueAssigneeMark from "../issue-assignee-mark";
import IssuePriorityIcon from "../issue-priority-icon";
import IssueStatusIcon from "../issue-status-icon";
import RunningDot from "../running-dot";
import createStyles from "./styles";

export type IssueRowProps = {
  issue: Issue;
  onPress: () => void;
  onLongPress?: () => void;
};

const IssueRow = ({ issue, onPress, onLongPress }: IssueRowProps) => {
  const { styles } = useThemeStyles(createStyles);
  const identifier = issueIdentifier(issue);
  const running = isIssueRunning(issue);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        identifier,
        issue.title,
        ISSUE_STATUS_LABELS[issue.status],
        ISSUE_PRIORITY_LABELS[issue.priority],
        issue.assignee === "person" && issue.assigneeName ? issue.assigneeName : ISSUE_ASSIGNEE_LABELS[assigneeChoice(issue.assignee)],
        running ? ISSUES_COPY.running : null,
      ]
        .filter(Boolean)
        .join(", ")}
      accessibilityHint={onLongPress ? ISSUES_COPY.rowHint : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.row}
      testID={`issue-row-${issue.id}`}
    >
      <View style={styles.top}>
        <IssuePriorityIcon priority={issue.priority} />
        <Text
          variant="caption"
          color="textSecondary"
          numberOfLines={1}
          tabular
          maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
          style={styles.grow}
          testID={`issue-row-${issue.id}-identifier`}
        >
          {identifier}
        </Text>
        {running ? <RunningDot label={ISSUES_COPY.running} testID={`issue-row-${issue.id}-running`} /> : null}
        <IssueAssigneeMark assignee={issue.assignee} testID={`issue-row-${issue.id}-assignee`} />
      </View>
      <View style={styles.top}>
        <IssueStatusIcon status={issue.status} />
        <Text variant="body" color={isClosedStatus(issue.status) ? "textSecondary" : "text"} numberOfLines={2} style={styles.grow}>
          {issue.title}
        </Text>
      </View>
      {issue.labels.length > 0 ? (
        <View style={styles.labels}>
          {issue.labels.map((label) => (
            <Chip key={label} label={label} />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
};

export default IssueRow;
