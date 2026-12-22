import { ROUTE } from "../../../shared/routes";
import { APP_NAME } from "../../../shared/runtime";
import { GlobalLayer } from "../../app/feedback";
import { BrandWordmark } from "../../components/BrandWordmark";
import { IconButton } from "../../components/IconButton";
import { IncognitoButton } from "../../components/IncognitoButton";
import { Titlebar } from "../../components/Titlebar";
import { ToastHost } from "../../components/Toast";
import { WindowControls } from "../../components/WindowControls";
import { useMachineSwitch } from "../../shell/hooks/use-machine-switch";
import { ConversationPane } from "../agents/conversation";
import { DeleteConfirmHost } from "../agents/DeleteConfirmHost";
import { ChatCapsule } from "./ChatCapsule";
import { FloatingNew } from "./FloatingNew";
import { FLOATING_CHAT_LABELS } from "./labels";
import { QuickRunList } from "./QuickRunList";
import { useFloatingChat } from "./use-floating-chat";
import styles from "./FloatingChat.module.css";

const floatingHome = () => ROUTE.float();

/** A small always-on-top window to send prompt after prompt; each one becomes a card that opens in the main window. */
export default function FloatingChat() {
  return <FloatingChatContent key={useMachineSwitch(floatingHome)} />;
}

function FloatingChatContent() {
  const chat = useFloatingChat();
  return (
    <>
      {chat.collapsed ? <ChatCapsule hasDraft={chat.hasDraft} onOpen={chat.restore} /> : null}
      <div className={styles.window} hidden={chat.collapsed}>
        <Titlebar
          trafficLightInset
          start={<BrandWordmark name={APP_NAME} />}
          controls={
            <>
              <IncognitoButton size={24} />
              <IconButton icon="minus" label={FLOATING_CHAT_LABELS.minimize} size={24} onClick={chat.minimize} />
              <IconButton icon="fullscreen" label={FLOATING_CHAT_LABELS.expand} size={24} onClick={chat.expand} />
              <WindowControls closeOnly />
            </>
          }
        />
        <main className={styles.body}>
          {chat.conversationId ? (
            <ConversationPane runId={chat.conversationId} compact onClose={chat.closeConversation} />
          ) : (
            <div className={styles.newView}>
              <QuickRunList />
              <FloatingNew {...chat.composer} />
            </div>
          )}
        </main>
        <DeleteConfirmHost />
        {chat.collapsed ? null : <GlobalLayer />}
        <ToastHost />
      </div>
    </>
  );
}
