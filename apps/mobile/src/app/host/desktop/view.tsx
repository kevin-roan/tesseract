import { useLocalSearchParams } from "expo-router";

import DesktopViewer from "@/features/remote-desktop/components/desktop-viewer";

export default function HostDesktopViewScreen() {
  const { source = "", view } = useLocalSearchParams<{ source?: string; view?: string }>();
  return <DesktopViewer source={source} viewOnly={view === "1"} />;
}
