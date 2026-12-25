import { LIMITS } from "@tesseract/protocol";
import type { IconName } from "../../theme/icons";
import type { SegmentOption } from "../../components/SegmentedControl";
import { BRAIN_EDITOR_LABELS } from "./labels";
import type { BrainEditorTab, BrainField, BrainForm } from "./types";

export const BRAIN_QUERY_KEYS = {
  list: ["brain"] as const,
  context: (id: string) => ["brain-context", id] as const,
};

export const BRAIN_ICON: IconName = "brain";
export const BRAIN_NEW_SUBROUTE = "new";
export const BRAIN_MAX_WIDTH = 860;
export const BRAIN_MAX_PICKS = LIMITS.maxRunBrainContexts;
export const BRAIN_CONTENT_LIMIT = LIMITS.maxBrainContentLength;
export const BRAIN_TITLE_LIMIT = LIMITS.maxNameLength;
/** The project dropdown's entry for contexts without one; project ids are never empty. */
export const BRAIN_GENERAL_KEY = "";
export const BRAIN_FIELDS: readonly BrainField[] = ["title", "projectId", "content"];
export const EMPTY_BRAIN_FORM: BrainForm = { title: "", projectId: null, content: "" };
export const NOT_FOUND_STATUS = 404;
export const BRAIN_LIST_RETRIES = 1;
export const BRAIN_EDITOR_TABS: readonly SegmentOption<BrainEditorTab>[] = [
  { id: "write", label: BRAIN_EDITOR_LABELS.tabs.write },
  { id: "preview", label: BRAIN_EDITOR_LABELS.tabs.preview },
];
