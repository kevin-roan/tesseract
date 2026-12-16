import { useConnection } from "../../app/connection";
import { activeMachine, machineLabel } from "../../features/machines";
import { SHELL_LABELS } from "../labels";

export function useMachineTitle(): string {
  const { machines, config } = useConnection();
  const active = activeMachine(machines);
  if (active) return machineLabel(active);
  return config?.name ?? SHELL_LABELS.sections.sandbox;
}
