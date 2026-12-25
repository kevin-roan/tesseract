import { StyleSheet, View } from "react-native";
import { ArrowClockwiseIcon, PlayIcon, StopIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import ListSection from "@/components/ui/list-section";
import Progress from "@/components/ui/progress";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { VerdictScreenState } from "../../hooks/use-verdict-screen";
import { VERDICT_COPY } from "../../utils/content";
import { verdictSummary } from "../../utils/progress";
import VerdictActionRow from "../verdict-action-row";
import VerdictChatRow from "../verdict-chat-row";

export type VerdictDetailProps = { screen: VerdictScreenState };

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    top: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    summary: { flex: 1 },
    buttons: { flexDirection: "row", gap: spacing.sm },
    button: { flex: 1 },
  });

const VerdictDetail = ({ screen }: VerdictDetailProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { verdict, progress, state } = screen;
  if (!verdict || !progress || !state) return null;

  return (
    <>
      <Card testID="verdict-summary">
        <View style={styles.top}>
          <Text variant="bodySmall" color={progress.attention > 0 ? "warning" : "textSecondary"} style={styles.summary}>
            {verdictSummary(verdict)}
          </Text>
          <Badge label={state.label} tone={state.tone} icon={state.icon} />
        </View>
        <Progress value={progress.fraction} tone={progress.tone} label={progress.label} />
        {verdict.requireSuccess ? (
          <Text variant="caption" color="textTertiary">
            {VERDICT_COPY.requireSuccess}
          </Text>
        ) : null}
        {screen.failure ? (
          <Text variant="bodySmall" color="danger">
            {screen.failure}
          </Text>
        ) : null}
        {screen.retryable > 0 ? (
          <Button
            label={VERDICT_COPY.retryChats(screen.retryable)}
            icon={ArrowClockwiseIcon}
            variant="secondary"
            size="sm"
            stretch
            loading={screen.retrying}
            disabled={screen.running}
            accessibilityHint={VERDICT_COPY.retryChatsHint}
            onPress={screen.retryChats}
            testID="verdict-retry"
          />
        ) : null}
        {screen.canRun || screen.active ? (
          <View style={styles.buttons}>
            {screen.canRun ? (
              <View style={styles.button}>
                <Button
                  label={screen.runLabel}
                  icon={PlayIcon}
                  variant={screen.retryable > 0 ? "ghost" : "secondary"}
                  size="sm"
                  stretch
                  loading={screen.running}
                  disabled={screen.retrying}
                  accessibilityHint={screen.active ? VERDICT_COPY.runNowHint : VERDICT_COPY.runFinishedHint}
                  onPress={screen.runNow}
                  testID="verdict-run"
                />
              </View>
            ) : null}
            {screen.active ? (
              <View style={styles.button}>
                <Button
                  label={VERDICT_COPY.cancel}
                  icon={StopIcon}
                  variant="ghost"
                  size="sm"
                  stretch
                  loading={screen.cancelling}
                  onPress={screen.cancel}
                  testID="verdict-cancel"
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </Card>
      <ListSection title={VERDICT_COPY.chats} count={verdict.chats.length}>
        {verdict.chats.map((chat) => (
          <VerdictChatRow key={chat.agentRunId} chat={chat} project={screen.projectName(chat.projectId)} fork={screen.forkOf(chat)} onOpen={screen.openChat} />
        ))}
      </ListSection>
      <ListSection title={VERDICT_COPY.actions} empty={VERDICT_COPY.noActions}>
        {verdict.actions.map((action, index) => (
          <VerdictActionRow
            key={index}
            action={action}
            result={verdict.actionResults[index]}
            index={index}
            disabled={screen.updating}
            onOpenRun={screen.openRun}
            onChooseAgent={screen.canEdit ? screen.chooseAgent : undefined}
          />
        ))}
      </ListSection>
    </>
  );
};

export default VerdictDetail;
