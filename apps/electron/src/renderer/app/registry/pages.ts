import { PAGE_IDS, PAGE_SECTIONS } from "../../../shared/routes";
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

const SANDBOX_PAGES: readonly PageDefinition[] = featurePages({ ...runtime.features, sandbox: true });

/** Any page this build has, also one the active machine does not offer (see `pagesFor`). */
export function findPage(id: string): PageDefinition | undefined {
  return REGISTERED.find((page) => page.id === id);
}

export function pagesFor(hostRuntime: boolean, sandboxUi = false): readonly PageDefinition[] {
  const pages = sandboxUi ? SANDBOX_PAGES : PAGES;
  return hostRuntime ? pages.filter((page) => !page.sandboxOnly) : pages;
}

export function pagesBySection(hostRuntime = false, sandboxUi = false): { section: PageDefinition["section"]; pages: PageDefinition[] }[] {
  const pages = pagesFor(hostRuntime, sandboxUi);
  return PAGE_SECTIONS.map((section) => ({ section, pages: pages.filter((page) => page.section === section) })).filter((group) => group.pages.length > 0);
}
