import type { ForkOrigin } from "../../components/ForkedFrom";
import type { InboxItem } from "@tesseract/protocol";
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

export interface InboxTarget {
  page: PageId;
  params: Record<string, unknown>;
}

export interface InboxRowModel {
  item: InboxItem;
  title: string;
  /** Where the item's chat was forked from. */
  fork: ForkOrigin | null;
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
