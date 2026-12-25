import { PAGE_MESSAGES, PAGE_STATES, type DevicePageKey, type DevicePageState } from "@tesseract/protocol";
import {
  ArrowsClockwiseIcon,
  CaretLeftIcon,
  CircleIcon,
  DeviceMobileIcon,
  HouseIcon,
  KeyboardIcon,
  PictureInPictureIcon,
  PowerIcon,
  SquareIcon,
} from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";

import type { HostDeviceKind } from "../types";

type ActionTemplate = Omit<HeaderAction, "onPress">;

/** Picture shape of a phone until the page reports one. */
export const DEVICE_ASPECT = 9 / 19.5;

export const DEVICE_FLOAT_ICON = DeviceMobileIcon;

export const DEVICE_ACTIONS = {
  keyboard: { id: "keyboard", icon: KeyboardIcon, label: "Keyboard" },
  rotate: { id: "rotate-device", icon: ArrowsClockwiseIcon, label: "Rotate the device" },
  float: { id: "float", icon: PictureInPictureIcon, label: "Float over the app" },
} satisfies Record<string, ActionTemplate>;

type DeviceKeyAction = ActionTemplate & { key: DevicePageKey };

export const DEVICE_TOOLBARS: Record<HostDeviceKind, { keys: readonly DeviceKeyAction[]; rotates: boolean }> = {
  android: {
    keys: [
      { id: "back", key: "back", icon: CaretLeftIcon, label: "Back" },
      { id: "home", key: "home", icon: CircleIcon, label: "Home" },
      { id: "recents", key: "app_switch", icon: SquareIcon, label: "Recent apps" },
    ],
    rotates: true,
  },
  ios: {
    keys: [
      { id: "home", key: "home", icon: HouseIcon, label: "Home" },
      { id: "lock", key: "power", icon: PowerIcon, label: "Lock" },
    ],
    rotates: false,
  },
};

const STATE_MESSAGES: Record<HostDeviceKind, string> = { android: PAGE_MESSAGES.androidState, ios: PAGE_MESSAGES.iosState };

const sizeOf = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);
const textOf = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

export function parseDeviceState(raw: string, kind: HostDeviceKind): DevicePageState | null {
  let message: Record<string, unknown> | null;
  try {
    message = JSON.parse(raw) as Record<string, unknown> | null;
  } catch {
    return null;
  }
  if (typeof message !== "object" || message === null || message.type !== STATE_MESSAGES[kind]) return null;
  const { state: name, commands, reason, deviceName, width, height } = message;
  const state = PAGE_STATES.find((item) => item === name);
  if (!state) return null;
  return { state, commands: commands === true, reason: textOf(reason), deviceName: textOf(deviceName), width: sizeOf(width), height: sizeOf(height) };
}
