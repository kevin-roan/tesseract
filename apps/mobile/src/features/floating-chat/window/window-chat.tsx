import { useEffect } from "react";

import SchemeScope from "@/components/scheme-scope";
import ToastHost from "@/components/ui/toast";
import { useAppScheme } from "@/features/settings/hooks/use-app-scheme";
import { useAppReady } from "@/hooks/use-app-ready";

import FloatingChat from "../components/floating-chat";
import { useWindowActions } from "./hooks/use-window-actions";

const WindowChat = () => {
  const scheme = useAppScheme();
  const { ready, paired } = useAppReady();
  const { minimize, expand, close } = useWindowActions();

  // Pairing needs the full app.
  useEffect(() => {
    if (ready && !paired) expand(null);
  }, [ready, paired, expand]);

  return (
    <SchemeScope scheme={scheme}>
      {ready && paired ? <FloatingChat host="window" onMinimize={minimize} onExpand={expand} onClose={close} /> : null}
      <ToastHost />
    </SchemeScope>
  );
};

export default WindowChat;
