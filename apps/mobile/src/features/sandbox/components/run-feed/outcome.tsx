import { View } from "react-native";
import { ArrowsLeftRightIcon } from "phosphor-react-native";

import Markdown from "@/components/markdown";
import ReferencedImages from "@/features/attachments/components/referenced-images";
import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import Text from "@/components/ui/text";
import ReplyActions from "@/features/chat/components/reply-actions";
import { CONVERSATION_COPY, HANDOFF_COPY } from "@/features/chat/utils/content";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { AgentRunScreenState } from "../../hooks/use-agent-run-screen";
import LimitNotice from "../limit-notice";
import RunShells from "../run-shells";
import createStyles from "./styles";

export type OutcomeProps = { screen: AgentRunScreenState };

/** Everything below the last event: result, errors with their way out, and the one-line brief with the reply's actions. */
const Outcome = ({ screen }: OutcomeProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.footer}>
      {screen.result ? <Markdown color="bubbleAssistantText">{screen.result}</Markdown> : null}
      <ReferencedImages text={screen.result} />
      <RunShells shells={screen.shells} />
      {screen.run?.error ? (
        <Notice
          tone="danger"
          title={CONVERSATION_COPY.error}
          message={screen.run.error}
          actionLabel={CONVERSATION_COPY.retry}
          onAction={screen.canRetryRun && !screen.retryingRun ? screen.retryRun : undefined}
        />
      ) : null}
      {screen.run?.limitResetsAt ? <LimitNotice run={screen.run} runs={screen.runs} /> : null}
      {screen.run?.state === "failed" && screen.handoff.available ? (
        <Button label={HANDOFF_COPY.action} icon={ArrowsLeftRightIcon} variant="secondary" size="sm" onPress={screen.handoff.open} testID="run-handoff" />
      ) : null}
      {screen.retryRunError ? <Notice tone="danger" message={screen.retryRunError} /> : null}
      {screen.brief || screen.reply ? (
        <View style={styles.brief}>
          <Text variant="caption" color="textTertiary" tabular style={styles.briefText} testID="run-brief">
            {screen.brief}
          </Text>
          {screen.run ? <ReplyActions id={screen.run.id} text={screen.reply} onFork={screen.fork.canFork(screen.run) ? screen.fork.start : undefined} copyTestID="run-copy-reply" speakTestID="run-speak-reply" forkTestID="run-fork-reply" /> : null}
        </View>
      ) : null}
      {screen.cancelError ? <Notice tone="danger" message={screen.cancelError} /> : null}
      {screen.syncNotice ? <Notice {...screen.syncNotice} onDismiss={screen.dismissSyncNotice} /> : null}
    </View>
  );
};

export default Outcome;
