import { StyleSheet, View } from "react-native";

import Header, { type HeaderAction } from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import SegmentedControl from "@/components/ui/segmented-control";
import { useSettingsStore } from "@/features/settings/store/settings-store";
import type { TerminalView } from "@/features/settings/types";
import RemoteSurface from "@/features/sandbox/components/remote-surface";
import type { useWebPageSession } from "@/features/sandbox/hooks/use-web-page-session";
import { pageTone, stateLabel } from "@/features/sandbox/utils/states";
import type { Tone } from "@/lib/tone";

import { useNativeTerminal, type TerminalStream } from "../../hooks/use-native-terminal";
import { TERMINALS_COPY } from "../../utils/content";
import NativeTerminal from "../native-terminal";

export type TerminalPageProps = {
  title: string;
  subtitle?: string;
  badge: { tone: Tone; label: string };
  actions: readonly HeaderAction[];
  page: ReturnType<typeof useWebPageSession>;
  /** What the custom terminal attaches to. */
  stream: TerminalStream;
  error: string | null;
  onBack: () => void;
};

const VIEW_SEGMENTS = [
  { value: "custom", label: TERMINALS_COPY.customView },
  { value: "system", label: TERMINALS_COPY.systemView },
] as const satisfies readonly { value: TerminalView; label: string }[];

const styles = StyleSheet.create({
  switcher: { paddingHorizontal: 12, paddingBottom: 8 },
  fill: { flex: 1 },
});

/** A terminal in either view, with its input kept above the keyboard. */
const TerminalPage = ({ title, subtitle, badge, actions, page, stream, error, onBack }: TerminalPageProps) => {
  const view = useSettingsStore((state) => state.terminalView);
  const setView = useSettingsStore((state) => state.setTerminalView);
  const custom = view === "custom";
  const native = useNativeTerminal(stream, custom);
  const status = custom ? { label: stateLabel(native.connection), tone: pageTone(native.connection) } : badge;

  const changeView = (next: TerminalView) => {
    // The page's ticket may have expired while the other view was open.
    if (next === "system") page.reconnect();
    setView(next);
  };

  return (
    <Screen
      scroll={false}
      avoidKeyboard
      header={
        <>
          <Header
            title={title}
            subtitle={[status.label, subtitle].filter(Boolean).join(" · ")}
            tone={status.tone}
            live={status.tone === "info"}
            onBack={onBack}
            actions={custom ? actions.map((action) => (action.id === "reconnect" ? { ...action, onPress: native.reconnect } : action)) : actions}
          />
          <View style={styles.switcher}>
            <SegmentedControl
              segments={VIEW_SEGMENTS}
              value={view}
              onChange={changeView}
              accessibilityLabel={TERMINALS_COPY.viewLabel}
              testID="terminal-view"
            />
          </View>
        </>
      }
      footer={error ? <Notice tone="danger" message={error} /> : undefined}
      testID="terminal-screen"
    >
      {custom ? (
        <NativeTerminal terminal={native} />
      ) : (
        <View style={styles.fill}>
          <RemoteSurface
            title={TERMINALS_COPY.page}
            url={page.url}
            origin={page.origin}
            isLoading={page.isLoading}
            error={page.error}
            surfaceRef={page.surfaceRef}
            onMessage={page.handleMessage}
            onLoad={page.handleLoad}
            onError={page.handleError}
            onTerminate={page.handleTerminate}
            onReconnect={page.reconnect}
          />
        </View>
      )}
    </Screen>
  );
};

export default TerminalPage;
