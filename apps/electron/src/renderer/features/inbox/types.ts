import type { ClaudeSession, InboxItem } from "@tesseract/protocol";
import type { PageId } from "../../../shared/routes";
import type { Tone } from "../../theme/colors";
import type { IconName } from "../../theme/icons";

export type InboxSectionId = "attention" | "unread" | "earlier";

export interface InboxSection {
  id: InboxSectionId;
  items: InboxItem[];
}

export interface InboxKindMeta {
  /** Corner mark on the project's logo; null for a finished chat, which needs none. */
  icon: IconName | null;
  tone: Tone;
  /** The item is about a chat, so its row is titled with the chat's title. */
  chat: boolean;
}

export type InboxTarget = { kind: "page"; page: PageId; params: Record<string, unknown> } | { kind: "transcript"; session: ClaudeSession };

export interface InboxRowModel {
  item: InboxItem;
  title: string;
  project: string | null;
  kindLabel: string;
  preview: string;
  time: string;
  logo: string | null;
  meta: InboxKindMeta;
  unread: boolean;
  attention: boolean;
}

export interface InboxRowSection {
  id: InboxSectionId;
  title: string;
  rows: InboxRowModel[];
}
