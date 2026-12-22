import { GlobalLayer } from "../../app/feedback";
import { Text } from "../../components/Text";
import { Titlebar } from "../../components/Titlebar";
import { ToastHost } from "../../components/Toast";
import { ConversationPane } from "../agents/conversation";
import { DeleteConfirmHost } from "../agents/DeleteConfirmHost";
import { CHAT_WINDOW_LABELS } from "./labels";
import { useChatWindow } from "./use-chat-window";
import styles from "./ChatWindow.module.css";

export default function ChatWindow() {
  const chat = useChatWindow();
  return (
    <div className={styles.window}>
      <Titlebar
        start={
          <Text variant="label" color="text-secondary" className={styles.title}>
            {CHAT_WINDOW_LABELS.title}
          </Text>
        }
        divider
      />
      <main className={styles.body}>{chat.runId ? <ConversationPane runId={chat.runId} compact={false} autoFocus onClose={chat.close} /> : null}</main>
      <DeleteConfirmHost />
      <GlobalLayer />
      <ToastHost />
    </div>
  );
}
