import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";

import { useHostStream } from "../../hooks/use-host-stream";
import type { HostDeviceKind } from "../../types";
import { STREAM_COPY } from "../../utils/content";
import HostStream from "../host-stream";
import HostStreamActions from "../host-stream-actions";

export type HostStreamViewProps = { kind: HostDeviceKind };

const HostStreamView = ({ kind }: HostStreamViewProps) => {
  const stream = useHostStream(kind);
  return (
    <Screen
      refreshing={stream.refreshing}
      onRefresh={stream.refresh}
      header={<Header title={STREAM_COPY.title} subtitle={stream.subtitle} onBack={stream.nav.back} />}
      footer={
        <HostStreamActions
          resetLabel={STREAM_COPY.reset}
          saveLabel={STREAM_COPY.save}
          onReset={stream.reset}
          onSave={stream.save}
          canSave={stream.dirty}
          saving={stream.saving}
          disabled={!stream.ready}
        />
      }
    >
      {stream.loading ? <EmptyState loading title={STREAM_COPY.title} /> : null}
      <HostStream stream={stream} />
    </Screen>
  );
};

export default HostStreamView;
