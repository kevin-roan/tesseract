import type { ProjectRuntime } from "@tesseract/protocol";

import type { MachineItem } from "@/components/ui/machine-switcher";
import type { PairedSandbox, SandboxLink } from "@/features/sandbox/types";
import { sandboxChoices } from "@/features/sandbox/utils/profile";
import { linkTone } from "@/features/sandbox/utils/states";

import { MACHINE_COPY } from "./content";
import { machineGroups } from "./runtime-mode";

export function runtimeLabel(runtime: ProjectRuntime | undefined): string | undefined {
  if (!runtime) return undefined;
  return runtime === "host" ? MACHINE_COPY.directLabel : MACHINE_COPY.sandboxBadge;
}

export const switcherBadge = (runtime: ProjectRuntime | undefined): string | undefined =>
  runtime === "sandbox" ? MACHINE_COPY.sandboxBadge : undefined;

/** One row per computer: a host workspace and the sandbox on it share a row, named by the host. */
export function machineItems(
  machines: PairedSandbox[],
  activeId: string | null,
  link: SandboxLink,
  runtime: ProjectRuntime | undefined,
  workspaces: Readonly<Record<string, string>> = {},
): MachineItem[] {
  const choices = sandboxChoices(machines, activeId);
  return machineGroups(
    machines.map(({ id }) => id),
    workspaces,
  ).flatMap(({ id, sandboxId, memberIds }) => {
    const choice = choices.find((entry) => entry.id === id);
    if (!choice) return [];
    const selected = activeId !== null && memberIds.includes(activeId);
    const detail = sandboxId ? [choice.detail, MACHINE_COPY.withSandbox].join(" · ") : choice.detail;
    return [
      {
        id,
        name: choice.label,
        detail: selected ? [runtimeLabel(runtime), detail].filter(Boolean).join(" · ") : detail,
        tone: selected ? linkTone(link) : "neutral",
        selected,
      },
    ];
  });
}
