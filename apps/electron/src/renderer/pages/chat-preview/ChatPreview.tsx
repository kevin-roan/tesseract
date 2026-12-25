import { ROUTE } from "../../../shared/routes";
import { GlobalLayer } from "../../app/feedback";
import { ToastHost } from "../../components/Toast";
import { useMachineSwitch } from "../../shell/hooks/use-machine-switch";
import { ConversationPane } from "../agents/conversation";
import { DeleteConfirmHost } from "../agents/DeleteConfirmHost";
import { useChatPreview } from "./use-chat-preview";
import styles from "./ChatPreview.module.css";

const previewHome = () => ROUTE.preview();

/** A chat to read and answer next to the floating chat, shown after a right-click on its card. */
export default function ChatPreview() {
  const revision = useMachineSwitch(previewHome);
  const { runId, close, controls } = useChatPreview();
  return (
    <main className={styles.window}>
      {runId ? <ConversationPane key={revision} runId={runId} compact={false} preview={controls} onClose={close} /> : null}
      <DeleteConfirmHost />
      <GlobalLayer />
      <ToastHost />
    </main>
  );
}
