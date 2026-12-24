import { useMemo } from "react";
import { View } from "react-native";
import { ArrowSquareOutIcon, PlayIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Text from "@/components/ui/text";
import ClaudeMark from "@/components/claude-mark";
import { useAppTheme } from "@/hooks/use-app-theme";
import { agentRunTone, stateLabel } from "@/features/sandbox/utils/states";
import RunChoicePicker from "@/features/chat/components/run-choice-picker";
import { IconSize } from "@/theme";

import type { IssueDetailState } from "../../hooks/use-issue-detail-screen";
import { ISSUE_DETAIL_COPY } from "../../utils/content";
import RunningDot from "../running-dot";
import createStyles from "./styles";

export type IssueClaudePanelProps = {
  claude: IssueDetailState["claude"];
};

const IssueClaudePanel = ({ claude }: IssueClaudePanelProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <Card style={styles.panel} testID="issue-claude">
      <View style={styles.header}>
        <ClaudeMark size={IconSize.md} />
        <Text variant="bodyStrong" style={styles.title}>
          {ISSUE_DETAIL_COPY.claude}
        </Text>
        {claude.running ? <RunningDot label={ISSUE_DETAIL_COPY.running} testID="issue-claude-running" /> : null}
        {claude.agentState ? <Badge label={stateLabel(claude.agentState)} tone={agentRunTone(claude.agentState)} /> : null}
      </View>
      {claude.hint ? (
        <Text variant="bodySmall" color="textSecondary" testID="issue-claude-hint">
          {claude.hint}
        </Text>
      ) : null}
      <RunChoicePicker choice={claude.choice} testID="issue" />
      <View style={styles.actions}>
        <Button
          label={claude.runLabel}
          icon={PlayIcon}
          size="sm"
          onPress={claude.runNow}
          disabled={!claude.canRun}
          loading={claude.dispatching}
          testID="issue-run-claude"
        />
        {claude.viewRun ? (
          <Button
            label={ISSUE_DETAIL_COPY.viewRun}
            icon={ArrowSquareOutIcon}
            variant="secondary"
            size="sm"
            onPress={claude.viewRun}
            testID="issue-view-run"
          />
        ) : null}
      </View>
    </Card>
  );
};

export default IssueClaudePanel;
