import { ROUTE } from "../../../shared/routes";
import { ToastHost } from "../../components/Toast";
import { useMachineSwitch } from "../../shell/hooks/use-machine-switch";
import { ConversationPreview } from "../agents/conversation";
import { useChatPreview } from "./use-chat-preview";
import styles from "./ChatPreview.module.css";

const previewHome = () => ROUTE.preview();

/** A chat to read without opening it, shown next to the floating chat after a right-click on its card. */
export default function ChatPreview() {
  const revision = useMachineSwitch(previewHome);
  const { runId, openInMain } = useChatPreview();
  return (
    <main className={styles.window}>
      {runId ? <ConversationPreview key={`${revision}:${runId}`} runId={runId} onOpen={openInMain} /> : null}
      <ToastHost />
    </main>
  );
}
