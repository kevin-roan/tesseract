import type { InboxKind } from "@tesseract/protocol";
import {
  ChatCircleDotsIcon,
  FileArrowDownIcon,
  GavelIcon,
  InfoIcon,
  ShieldWarningIcon,
  XCircleIcon,
  type Icon,
} from "phosphor-react-native";

import type { Tone } from "@/lib/tone";

export type InboxKindMeta = {
  /** Corner mark on the project's logo; null for a finished chat, which needs none. */
  badge: Icon | null;
  tone: Tone;
  label: string;
  /** The item is about a chat, so its card is titled with the chat's title. */
  chat: boolean;
};

const KIND_META: Record<InboxKind, InboxKindMeta> = {
  needs_input: { badge: ChatCircleDotsIcon, tone: "warning", label: "Waiting for your reply", chat: true },
  permission: { badge: ShieldWarningIcon, tone: "warning", label: "Asking for permission", chat: true },
  completed: { badge: null, tone: "success", label: "Finished", chat: true },
  failed: { badge: XCircleIcon, tone: "danger", label: "Failed", chat: true },
  status: { badge: InfoIcon, tone: "info", label: "Update", chat: false },
  file: { badge: FileArrowDownIcon, tone: "info", label: "Shared a file", chat: false },
  verdict: { badge: GavelIcon, tone: "info", label: "Verdict", chat: false },
};

export const inboxKindMeta = (kind: InboxKind): InboxKindMeta => KIND_META[kind];
