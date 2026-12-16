import type { ProjectCardModel } from "./model";

export const PROJECT_GALLERY_WIDTH = 680;

export const PROJECT_GALLERY_CARDS: readonly ProjectCardModel[] = [
  {
    id: "northwind",
    title: "northwind",
    subtitle: "Node · pnpm · nimble-lotus",
    confidential: { label: "Confidential", tone: "warning" },
    activity: { label: "1 running", tone: "success" },
    branch: "main",
    dirty: { label: "Uncommitted changes", tone: "warning" },
    commit: "feat: update the profile screen",
    commitWhen: "5d ago",
    tags: ["Web bundle", "Build script"],
  },
  {
    id: "tesseract",
    title: "tesseract",
    subtitle: "Node · bun · tesseract-mobile",
    activity: { label: "Idle", tone: "neutral" },
    branch: "main",
    dirty: { label: "Uncommitted changes", tone: "warning" },
    commit: "feat; more features",
    commitWhen: "5h ago",
    tags: [],
  },
  {
    id: "retail-app",
    title: "retail-app",
    subtitle: "Electron · bun · brave-hare",
    activity: { label: "Idle", tone: "neutral" },
    branch: "feature/settings-page-into-main",
    dirty: { label: "Uncommitted changes", tone: "warning" },
    commit: "feat; add settings page",
    commitWhen: "1d ago",
    tags: ["Linux AppImage", "Windows installer", "Build script"],
  },
  {
    id: "store-production",
    title: "store-production",
    subtitle: "Expo · bun · store-production",
    activity: { label: "Idle", tone: "neutral" },
    branch: "release/app-fixes",
    dirty: { label: "Uncommitted changes", tone: "warning" },
    commit: "chore; eas updates",
    commitWhen: "2026-09-21",
    tags: ["Android APK"],
  },
];
