import type { Tone } from "@/lib/tone";

import type { PairingStatus } from "../types";

export type PairStatusLine = { tone: Tone; message: string };

export const GATE_LABEL = "Loading computers…";

export const PAIR_MANUAL_PARAMS = { manual: "1" } as const;

export const PAIR_SCREEN = {
  title: "Add a computer",
  subtitle: "Connect over your tailnet",
  manualTitle: "Or enter it by hand",
  linkFormTitle: "Check the details",
  linkTitle: "Opened from a pairing link",
  linkMessage:
    "The token gives full control: on a computer with direct access, agents and commands run as you on your real files. Only pair with a computer you run yourself.",
  noticeTitle: "The code gives full control",
  notice: "With direct access, agents and commands run as you on the computer's real files. Only pair with computers you run yourself.",
  loopbackTitle: "This address only works on the computer",
  loopback:
    "127.0.0.1 and localhost point at this phone. Connect the computer to your tailnet, restart Tesseract there, and scan the new code.",
} as const;

export const QR_SCANNER = {
  title: "Scan the pairing code",
  footer: "Point the camera at the code shown by the desktop app or the command line.",
  rescan: "Scan again",
  allow: "Allow camera",
  openSettings: "Open Settings",
  promptMessage: "Scan the code shown by the Tesseract desktop app, `tesseract add --qr` or `tesseract pair` to connect in one step.",
  blockedMessage: "Camera access is turned off for Tesseract. Allow it in Settings to scan the pairing code.",
} as const;

export const PAIRING_FIELDS = {
  url: {
    label: "Address",
    hint: "The computer's tailnet address, or paste a tesseract://pair link.",
    placeholder: "http://my-computer.your-tailnet.ts.net:7702",
  },
  token: {
    label: "Token",
    hint: "Part of the pairing link shown on the computer.",
    placeholder: "Pairing token",
  },
  name: {
    label: "Name (optional)",
    placeholder: "Defaults to the computer's name",
  },
} as const;

type PairingFieldContent = { label: string; hint?: string; placeholder: string };

export type PairingFieldsContent = { url: PairingFieldContent; token: PairingFieldContent; name: PairingFieldContent };

export const PAIRING_SUBMIT_LABEL = "Add computer";

export function pairingStatusLine(
  status: PairingStatus,
  message: string | null,
  validatingMessage = "Checking the computer…",
): PairStatusLine | null {
  if (message) return { tone: "danger", message };
  if (status === "validating") return { tone: "neutral", message: validatingMessage };
  if (status === "paired") return { tone: "success", message: "Paired." };
  return null;
}
