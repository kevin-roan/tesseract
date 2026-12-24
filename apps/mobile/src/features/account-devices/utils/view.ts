import { CubeIcon, DesktopIcon, HardDrivesIcon, type Icon } from "phosphor-react-native";

import type { Tone } from "@/lib/tone";
import type { PairedSandbox } from "@/features/sandbox/types";
import { DEVICE_KIND_LABELS } from "@/features/account/utils/content";

import type { ClaimAttempt, ClaimedMachine } from "../store/claims-store";
import { baseUrlOf, type Computer, type ComputerStatus } from "./computers";
import { COMPUTER_STATUS_VIEW, COMPUTERS_COPY } from "./content";

export type ComputerRow = {
  id: string;
  computer: Computer;
  title: string;
  subtitle: string;
  status: ComputerStatus;
  tone: Tone;
  error: string | null;
  /** The saved computer, once claimed. */
  sandboxId: string | null;
  actionLabel: string | null;
  icon: Icon;
};

export type ComputerRowState = {
  accountId: string | null;
  claims: readonly ClaimedMachine[];
  attempts: Readonly<Record<string, ClaimAttempt>>;
  sandboxes: readonly PairedSandbox[];
};

const ICONS: Record<string, Icon> = { sandbox: CubeIcon, desktop: DesktopIcon, server: HardDrivesIcon };

export function savedSandboxId(computer: Computer, { accountId, claims, sandboxes }: ComputerRowState): string | null {
  const saved = new Set(sandboxes.map(({ id }) => id));
  const claim = claims.find(
    (entry) => entry.nodeId === computer.id && entry.accountId === accountId && entry.service !== "host-shell" && saved.has(entry.sandboxId),
  );
  return claim?.sandboxId ?? null;
}

export function computerStatus(computer: Computer, attempt: ClaimAttempt | undefined, sandboxId: string | null): ComputerStatus {
  if (attempt?.status === "claiming") return "claiming";
  if (sandboxId) return "saved";
  if (attempt?.status === "error") return "error";
  return computer.online ? "available" : "offline";
}

const ACTIONS: Record<ComputerStatus, string | null> = {
  saved: COMPUTERS_COPY.open,
  claiming: null,
  error: COMPUTERS_COPY.retry,
  available: COMPUTERS_COPY.connect,
  offline: null,
};

export function computerRows(computers: readonly Computer[], state: ComputerRowState): ComputerRow[] {
  return computers.map((computer) => {
    const attempt = state.attempts[computer.id];
    const sandboxId = savedSandboxId(computer, state);
    const status = computerStatus(computer, attempt, sandboxId);
    const view = COMPUTER_STATUS_VIEW[status];
    const kind = DEVICE_KIND_LABELS[computer.kind];
    return {
      id: computer.id,
      computer,
      title: computer.hostname,
      subtitle: [kind, view.label].filter(Boolean).join(" · "),
      status,
      tone: view.tone,
      error: status === "error" && attempt?.status === "error" ? attempt.message : null,
      sandboxId,
      actionLabel: ACTIONS[status],
      icon: ICONS[computer.kind] ?? DesktopIcon,
    };
  });
}

/** The rows not saved on this phone yet, neither through a claim nor by pairing the same address with a code. */
export function unsavedRows(rows: readonly ComputerRow[], sandboxes: readonly PairedSandbox[]): ComputerRow[] {
  const addresses = new Set(sandboxes.map(({ baseUrl }) => baseUrl));
  const paired = ({ steps, host }: Computer) =>
    steps.some((step) => step.service !== "host-shell" && addresses.has(baseUrlOf(step.host ?? host, step.port) ?? ""));
  return rows.filter((row) => row.status === "claiming" || (!row.sandboxId && !paired(row.computer)));
}
