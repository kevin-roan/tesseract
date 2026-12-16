import type { ChoiceOption } from "./model";

export const PROJECT_CHOICES: readonly ChoiceOption[] = [
  { id: "all", label: "All projects" },
  { id: "northwind", label: "northwind" },
  { id: "tesseract", label: "tesseract" },
  { id: "retail-app", label: "retail-app" },
  { id: "store-production", label: "store-production" },
];

export const SOURCE_CHOICES: readonly ChoiceOption[] = [
  { id: "all", label: "All sources" },
  { id: "phone", label: "Phone" },
  { id: "desktop", label: "Desktop" },
];

export const CHOICE_GALLERY_LABELS = {
  project: "Filter by project",
  source: "Filter by source",
} as const;
