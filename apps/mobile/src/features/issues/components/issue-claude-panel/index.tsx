import { useMemo } from "react";
import { View } from "react-native";
import { ArrowSquareOutIcon, CaretDownIcon, PlayIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Chip from "@/components/ui/chip";
import Text from "@/components/ui/text";
import ClaudeMark from "@/components/claude-mark";
import { useAppTheme } from "@/hooks/use-app-theme";
import { agentRunTone, stateLabel } from "@/features/sandbox/utils/states";
import ChoiceSheet from "@/features/chat/components/choice-sheet";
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
      <View style={styles.actions}>
        <Chip
          label={claude.agent.label}
          icon={claude.agent.icon}
          accessibilityHint={claude.agent.sheet.title}
          onPress={() => claude.openSheet("agent")}
          testID="issue-agent-chip"
        />
        <Chip
          label={claude.model.label}
          icon={CaretDownIcon}
          accessibilityHint={claude.model.sheet.title}
          onPress={() => claude.openSheet("model")}
          testID="issue-model-chip"
        />
      </View>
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
      <ChoiceSheet
        visible={claude.sheet === "agent"}
        title={claude.agent.sheet.title}
        footnote={claude.agent.sheet.footnote}
        options={claude.agent.options}
        selectedId={claude.agent.id}
        onSelect={claude.agent.select}
        onClose={claude.closeSheet}
        testID="issue-agent-sheet"
      />
      <ChoiceSheet
        visible={claude.sheet === "model"}
        title={claude.model.sheet.title}
        footnote={claude.model.sheet.footnote}
        options={claude.model.options}
        selectedId={claude.model.id}
        onSelect={claude.model.select}
        onClose={claude.closeSheet}
        testID="issue-model-sheet"
      />
    </Card>
  );
};

export default IssueClaudePanel;
