import { View } from "react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useFloatingChat } from "../../hooks/use-floating-chat";
import { FloatingHostContext } from "../../hooks/use-floating-host";
import type { FloatingHost } from "../../types";
import { FLOATING_CHAT_COPY } from "../../utils/constants";
import Conversation from "../conversation";
import FloatingHeader from "../floating-header";
import NewChat from "../new-chat";
import WindowControls from "../window-controls";
import createStyles from "./styles";

export type FloatingChatProps = {
  /** `app`: a movable window inside Tesseract. `window`: fills the Android window that floats over other apps. */
  host: FloatingHost;
  onMinimize: () => void;
  /** Opens the shown chat, or the chats tab, in the full app. */
  onExpand: (runId: string | null) => void;
  onClose: () => void;
};

/** The phone's quick chat: send message after message, each one a card, or read and answer one chat. */
const FloatingChat = ({ host, onMinimize, onExpand, onClose }: FloatingChatProps) => {
  const { styles } = useThemeStyles(createStyles);
  const chat = useFloatingChat(host, onExpand);
  const redacted = chat.incognito.on;
  const controls = <WindowControls incognito={chat.incognito} onExpand={chat.expand} onMinimize={onMinimize} onClose={onClose} />;

  return (
    <FloatingHostContext.Provider value={host}>
      <View style={styles.window} testID="floating-chat">
        {chat.runId ? (
          <Conversation runId={chat.runId} redacted={redacted} controls={controls} onBack={chat.back} onSwitch={chat.select} />
        ) : (
          <>
            <FloatingHeader title={FLOATING_CHAT_COPY.brand} controls={controls} />
            <NewChat host={host} redacted={redacted} onOpenRun={chat.select} onLeave={onMinimize} />
          </>
        )}
      </View>
    </FloatingHostContext.Provider>
  );
};

export default FloatingChat;
