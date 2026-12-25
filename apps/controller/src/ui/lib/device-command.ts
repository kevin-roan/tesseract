import { DEVICE_PAGE_KEYS, type DevicePageCommand } from "@tesseract/protocol/bridge";

export function parseDeviceCommand(value: unknown): DevicePageCommand | null {
  if (typeof value !== "object" || value === null) return null;
  const command = value as Record<string, unknown>;
  switch (command.kind) {
    case "rotate":
      return { kind: "rotate" };
    case "key": {
      const key = DEVICE_PAGE_KEYS.find((name) => name === command.key);
      return key ? { kind: "key", key } : null;
    }
    case "key-bar":
      return typeof command.visible === "boolean" ? { kind: "key-bar", visible: command.visible } : null;
    case "keyboard":
      return typeof command.open === "boolean" ? { kind: "keyboard", open: command.open } : null;
    default:
      return null;
  }
}
