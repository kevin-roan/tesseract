import type { AccountDevice } from "@tesseract/protocol";

import { computerFromDevice, type Computer } from "@/features/account-devices/utils/computers";

export const sandboxNode: AccountDevice = {
  id: "11",
  hostname: "sandbox",
  dnsName: "sandbox.tesseract.internal.",
  ips: ["100.64.0.2"],
  kind: "sandbox",
  online: true,
  lastSeen: null,
};

export const deskNode: AccountDevice = {
  id: "12",
  hostname: "desk",
  dnsName: null,
  ips: ["100.64.0.4", "fd7a::4"],
  kind: "desktop",
  online: true,
  lastSeen: null,
};

export const phoneNode: AccountDevice = {
  id: "13",
  hostname: "devs-iphone-ab12",
  dnsName: "devs-iphone-ab12.tesseract.internal.",
  ips: ["100.64.0.3"],
  kind: "mobile",
  online: true,
  lastSeen: null,
};

export const offlineServer: AccountDevice = {
  id: "14",
  hostname: "attic",
  dnsName: "attic.tesseract.internal.",
  ips: ["100.64.0.5"],
  kind: "server",
  online: false,
  lastSeen: "2026-11-01T00:00:00.000Z",
};

export const SUFFIX = "tesseract.internal";

export const asComputer = (device: AccountDevice, suffix: string | null = SUFFIX): Computer => computerFromDevice(device, suffix) as Computer;

export const sandboxComputer = asComputer(sandboxNode);
export const deskComputer = asComputer(deskNode);
export const offlineComputer = asComputer(offlineServer);
