import { useLocalSearchParams } from "expo-router";

import HostStreamView from "@/features/host-shell/components/host-stream-view";
import { streamKindFrom } from "@/features/host-shell/utils/stream";

export default function HostStreamScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return <HostStreamView kind={streamKindFrom(kind)} />;
}
