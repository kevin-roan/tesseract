import { ClipboardIcon, DeviceMobileIcon, ImagesIcon, MonitorIcon, type Icon } from "phosphor-react-native";

import type { CaptureSource } from "../types";

export const CAPTURE_ICONS: Record<CaptureSource, Icon> = {
  app: DeviceMobileIcon,
  screen: MonitorIcon,
  library: ImagesIcon,
  clipboard: ClipboardIcon,
};
