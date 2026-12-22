import type { PreferencesSectionId } from "../../../shared/routes";
import { REVEALED_ATTRIBUTE } from "./constants";
import type { SettingEntry } from "./model";

/** The group and row titles on a settings page; names of accounts and projects (`data-private`) are left out. */
export function settingEntries(body: HTMLElement | null, id: PreferencesSectionId): SettingEntry[] {
  const titles = body?.querySelectorAll<HTMLElement>(`[data-pane="${id}"] [data-setting-title]`) ?? [];
  return Array.from(titles)
    .filter((element) => !element.closest("[data-private]") && !element.querySelector("[data-private]"))
    .map((element) => ({ title: element.textContent?.trim() ?? "", target: element }))
    .filter((entry) => entry.title !== "");
}

/** Scrolls a setting into view and flashes it. */
export function revealSetting(title: HTMLElement): void {
  if (!title.isConnected) return;
  const target = title.closest<HTMLElement>("[data-setting-row]") ?? title;
  target.scrollIntoView?.({ block: "center" });
  target.removeAttribute(REVEALED_ATTRIBUTE);
  void target.offsetWidth;
  target.setAttribute(REVEALED_ATTRIBUTE, "");
  target.addEventListener("animationend", () => target.removeAttribute(REVEALED_ATTRIBUTE), { once: true });
}
