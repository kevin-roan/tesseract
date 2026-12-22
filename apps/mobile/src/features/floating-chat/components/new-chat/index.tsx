import { ScrollView, View } from "react-native";

import Notice from "@/components/ui/notice";
import Text from "@/components/ui/text";
import DropZone from "@/features/attachments/components/drop-zone";
import ChatComposer from "@/features/chat/components/chat-composer";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useLiveTasks } from "../../hooks/use-live-tasks";
import { useNewChat } from "../../hooks/use-new-chat";
import { useQuickRuns } from "../../hooks/use-quick-runs";
import type { FloatingHost } from "../../types";
import { FLOATING_CHAT_COPY } from "../../utils/constants";
import LiveTaskRow from "../live-task-row";
import QuickRunCard from "../quick-run-card";
import createStyles from "./styles";

export type NewChatProps = {
  host: FloatingHost;
  redacted: boolean;
  onOpenRun: (id: string) => void;
  onLeave: () => void;
};

/** What runs now and what was sent from here, above a composer that is always ready for the next message. */
const NewChat = ({ host, redacted, onOpenRun, onLeave }: NewChatProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { composer, sharedCount, attachShared } = useNewChat(redacted);
  const { items, machine, settle } = useQuickRuns();
  const live = useLiveTasks({ host, onOpenRun, onLeave });
  const sent = new Set(items.map((item) => item.runId));
  const tasks = live.tasks.filter((task) => !sent.has(task.id));

  return (
    <DropZone onDrop={composer.drop} enabled={composer.attachments.canAttach} style={styles.view}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" testID="floating-runs">
        {tasks.length > 0 ? (
          <View>
            <Text variant="overline" color="textSecondary" style={styles.heading}>
              {FLOATING_CHAT_COPY.running}
            </Text>
            {tasks.map((task) => (
              <LiveTaskRow key={task.id} task={task} redacted={redacted} onOpen={() => live.open(task.id, task.kind)} onStop={() => live.stop(task.id)} />
            ))}
          </View>
        ) : null}
        {items.length > 0 ? (
          <View accessibilityLabel={FLOATING_CHAT_COPY.runs} style={styles.cards}>
            {items.map((item) => (
              <QuickRunCard
                key={item.key}
                item={item}
                machine={machine}
                redacted={redacted}
                onOpen={() => onOpenRun(item.runId)}
                onSettle={() => settle(item.key)}
                onStop={item.running ? () => live.stop(item.runId) : undefined}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.composer}>
        <ChatComposer
          composer={composer}
          placeholder={FLOATING_CHAT_COPY.placeholder}
          banner={
            sharedCount > 0 ? (
              <Notice message={FLOATING_CHAT_COPY.attachShared(sharedCount)} actionLabel={FLOATING_CHAT_COPY.attachSharedAction} onAction={attachShared} />
            ) : null
          }
          testID="floating-composer"
        />
      </View>
    </DropZone>
  );
};

export default NewChat;
