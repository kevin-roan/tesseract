import { useCallback } from "react";
import { useActionMenu } from "../../../components/ActionMenu";
import { MACHINE_LABELS as L } from "../labels";
import { useMachineActionSections } from "./use-machine-menu";
import { useMachines } from "./use-machines";
import { useNetworkMachines } from "./use-network-machines";

export function useMachineSwitcher() {
  const menu = useActionMenu();
  const machines = useMachines();
  const actions = useMachineActionSections();
  const network = useNetworkMachines();
  const { refresh: findNetwork } = network;
  const { refreshStatus, active, connecting } = machines;
  const { openBelow } = menu;

  const toggle = useCallback(
    (target: HTMLElement) => {
      if (menu.open) {
        menu.close();
        return;
      }
      refreshStatus(true);
      findNetwork();
      openBelow(target);
    },
    [menu, openBelow, refreshStatus, findNetwork],
  );

  const name = active?.label ?? null;
  return {
    menu,
    machines: machines.machines,
    actions,
    switchTo: machines.switchTo,
    network: network.machines,
    connectNetwork: network.connect,
    toggle,
    name: connecting ? L.connecting : name,
    tooltip: connecting && name ? L.connectingTo(name) : L.switcherTooltip,
  };
}
