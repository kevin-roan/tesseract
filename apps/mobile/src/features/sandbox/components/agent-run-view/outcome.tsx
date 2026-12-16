import { View } from "react-native";

import Markdown from "@/components/markdown";
import Notice from "@/components/ui/notice";
import Text from "@/components/ui/text";
import { CONVERSATION_COPY } from "@/features/chat/utils/content";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { useAgentRunScreen } from "../../hooks/use-agent-run-screen";
import RunShells from "../run-shells";
import createStyles from "./styles";

export type OutcomeProps = { screen: ReturnType<typeof useAgentRunScreen> };

/** Everything below the last event: result, errors with their way out, and the one-line brief. */
const Outcome = ({ screen }: OutcomeProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.footer}>
      {screen.result ? <Markdown color="bubbleAssistantText">{screen.result}</Markdown> : null}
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
      {screen.retryRunError ? <Notice tone="danger" message={screen.retryRunError} /> : null}
      {screen.brief ? (
        <Text variant="caption" color="textTertiary" tabular testID="run-brief">
          {screen.brief}
        </Text>
      ) : null}
      {screen.streamError ? (
        <Notice tone="warning" message={screen.streamError} actionLabel={CONVERSATION_COPY.reconnect} onAction={screen.retry} />
      ) : null}
      {screen.cancelError ? <Notice tone="danger" message={screen.cancelError} /> : null}
      {screen.syncNotice ? <Notice {...screen.syncNotice} onDismiss={screen.dismissSyncNotice} /> : null}
    </View>
  );
};

export default Outcome;
