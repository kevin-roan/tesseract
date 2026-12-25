import type { Project } from "@tesseract/protocol";
import type { CSSProperties } from "react";
import type { Tone } from "../../theme/colors";
import { PROJECT_TINT_COUNT, rgbTriplet } from "../../../shared/themes";
import { FRAMEWORK_LOGOS } from "./constants";

export interface ProjectBadge {
  logo: string | null;
  tint: number | null;
  color?: string | null;
}

export const NO_PROJECT_BADGE: ProjectBadge = { logo: null, tint: null };

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(text: string): number {
  let crc = 0xffffffff;
  for (const byte of new TextEncoder().encode(text)) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function projectTint(projectId: string): number {
  return crc32(projectId) % PROJECT_TINT_COUNT;
}

export function frameworkLogo(framework: string | null | undefined): string | null {
  return FRAMEWORK_LOGOS[framework ?? "unknown"] ?? null;
}

export function projectBadges(
  projects: readonly (Pick<Project, "id" | "framework"> & { color?: string | null })[] | null | undefined,
): Record<string, ProjectBadge> {
  const badges: Record<string, ProjectBadge> = {};
  const taken = new Set<number>();
  const sorted = [...(projects ?? [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const project of sorted) {
    let tint = projectTint(project.id);
    for (let step = 0; step < PROJECT_TINT_COUNT; step += 1) {
      const candidate = (tint + step) % PROJECT_TINT_COUNT;
      if (!taken.has(candidate)) {
        tint = candidate;
        break;
      }
    }
    taken.add(tint);
    badges[project.id] = {
      logo: frameworkLogo(project.framework),
      tint,
      ...(project.color ? { color: project.color } : {}),
    };
  }
  return badges;
}

export interface RunMark {
  tone: Tone;
  badge: Tone | null;
  live: boolean;
}

export function runMark(state: string): RunMark {
  if (state === "running") return { tone: "info", badge: "info", live: true };
  if (state === "failed") return { tone: "danger", badge: "danger", live: false };
  if (state === "cancelled") return { tone: "neutral", badge: null, live: false };
  return { tone: "info", badge: null, live: false };
}

export function tintValue(tint: number | null | undefined, color?: string | null): string | null {
  if (color) return rgbTriplet(color);
  return tint === null || tint === undefined ? null : `var(--to-tint-${tint})`;
}

export function tintStyle(tint: number | null | undefined, color?: string | null): CSSProperties | undefined {
  const value = tintValue(tint, color);
  return value === null ? undefined : ({ "--project-tint": value } as CSSProperties);
}

export function projectBadge(projectId: string | null | undefined, badges: Readonly<Record<string, ProjectBadge>>): ProjectBadge {
  if (!projectId) return NO_PROJECT_BADGE;
  return badges[projectId] ?? { logo: null, tint: projectTint(projectId) };
}
