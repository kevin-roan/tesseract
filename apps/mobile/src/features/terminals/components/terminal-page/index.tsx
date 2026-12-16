import Header, { type HeaderAction } from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import RemoteSurface from "@/features/sandbox/components/remote-surface";
import type { useWebPageSession } from "@/features/sandbox/hooks/use-web-page-session";
import type { Tone } from "@/lib/tone";

import { TERMINALS_COPY } from "../../utils/content";

export type TerminalPageProps = {
  title: string;
  subtitle?: string;
  badge: { tone: Tone; label: string };
  actions: readonly HeaderAction[];
  page: ReturnType<typeof useWebPageSession>;
  error: string | null;
  onBack: () => void;
};

/** A terminal page with its key row kept above the keyboard. */
const TerminalPage = ({ title, subtitle, badge, actions, page, error, onBack }: TerminalPageProps) => (
  <Screen
    scroll={false}
    avoidKeyboard
    header={
      <Header
        title={title}
        subtitle={[badge.label, subtitle].filter(Boolean).join(" · ")}
        tone={badge.tone}
        live={badge.tone === "info"}
        onBack={onBack}
        actions={actions}
      />
    }
    footer={error ? <Notice tone="danger" message={error} /> : undefined}
    testID="terminal-screen"
  >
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
  </Screen>
);

export default TerminalPage;
