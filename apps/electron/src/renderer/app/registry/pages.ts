import { PAGE_IDS, PAGE_SECTIONS, type PageId } from "../../../shared/routes";
import { pageEnabled, type FeatureFlags } from "../../../shared/features";
import type { PageDefinition } from "../define";
import { runtime } from "../runtime";

const modules = import.meta.glob<{ default: PageDefinition }>("../../pages/*/page.ts", { eager: true });

const REGISTERED: readonly PageDefinition[] = Object.values(modules)
  .map((module) => module.default)
  .filter((page) => (PAGE_IDS as readonly string[]).includes(page.id))
  .sort(
    (a, b) =>
      PAGE_SECTIONS.indexOf(a.section) - PAGE_SECTIONS.indexOf(b.section) ||
      a.order - b.order ||
      a.title.localeCompare(b.title),
  );

export function featurePages(features: FeatureFlags): readonly PageDefinition[] {
  return REGISTERED.filter((page) => pageEnabled(page.id, features));
}

export const PAGES: readonly PageDefinition[] = featurePages(runtime.features);

export function findPage(id: string): PageDefinition | undefined {
  return PAGES.find((page) => page.id === id);
}

export function pagesFor(hostRuntime: boolean): readonly PageDefinition[] {
  return hostRuntime ? PAGES.filter((page) => !page.sandboxOnly) : PAGES;
}

export function pagesBySection(hostRuntime = false): { section: PageDefinition["section"]; pages: PageDefinition[] }[] {
  return PAGE_SECTIONS.map((section) => ({ section, pages: pagesFor(hostRuntime).filter((page) => page.section === section) })).filter(
    (group) => group.pages.length > 0,
  );
}

export function isRegisteredPage(id: string): id is PageId {
  return PAGES.some((page) => page.id === id);
}
