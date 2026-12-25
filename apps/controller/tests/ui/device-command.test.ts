import { describe, expect, test } from "bun:test";
import { parseDeviceCommand } from "../../src/ui/lib/device-command";

describe("parseDeviceCommand", () => {
  test.each([
    { kind: "key", key: "app_switch" },
    { kind: "rotate" },
    { kind: "keyboard", open: true },
    { kind: "key-bar", visible: false },
  ])("takes %j", (command) => {
    expect(parseDeviceCommand(command)).toEqual(command as never);
  });

  test.each([null, "rotate", { kind: "key", key: "volume_up" }, { kind: "keyboard" }, { kind: "key-bar", visible: "no" }, { kind: "tap" }])("refuses %j", (command) => {
    expect(parseDeviceCommand(command)).toBeNull();
  });
});
