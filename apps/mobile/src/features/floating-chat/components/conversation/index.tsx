import type { ReactNode } from "react";
import { View } from "react-native";

import DropZone from "@/features/attachments/components/drop-zone";
import ForkedFrom from "@/features/chats/components/forked-from";
import RunFeed from "@/features/sandbox/components/run-feed";
import RunFooter from "@/features/sandbox/components/run-footer";
import { useAgentRunScreen } from "@/features/sandbox/hooks/use-agent-run-screen";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useComposerAttach } from "../../hooks/use-composer-attach";
import { chatTitle } from "../../hooks/use-quick-runs";
import { FLOATING_CHAT_COPY } from "../../utils/constants";
import FloatingHeader from "../floating-header";
import createStyles from "./styles";

export type ConversationProps = {
  runId: string;
  redacted: boolean;
  controls: ReactNode;
  onBack: () => void;
  /** Follows the chat to its next turn. */
  onSwitch: (id: string) => void;
};

/** One chat inside the floating window: messages, questions and the reply composer, without the screen's tabs and tools. */
const Conversation = ({ runId, redacted, controls, onBack, onSwitch }: ConversationProps) => {
  const { styles } = useThemeStyles(createStyles);
  const screen = useAgentRunScreen(runId, onSwitch);
  const { run, badge, composer } = screen;
  useComposerAttach(composer);

  return (
    <>
      <FloatingHeader
        title={run ? chatTitle(run) : FLOATING_CHAT_COPY.brand}
        subtitle={badge?.label}
        note={<ForkedFrom origin={screen.forkedFrom} onOpen={onSwitch} redacted={redacted} />}
        tone={badge?.tone}
        live={screen.running}
        redacted={redacted && run !== undefined}
        onBack={onBack}
        controls={controls}
      />
      <DropZone onDrop={composer.drop} enabled={screen.showComposer && !screen.question && composer.attachments.canAttach} style={styles.body}>
        <RunFeed screen={screen} />
        <View style={styles.footer}>
          <RunFooter screen={screen} />
        </View>
      </DropZone>
    </>
  );
};

export default Conversation;
