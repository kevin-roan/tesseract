import { useCallback, useState } from "react";
import type { NetworkMachine } from "../../../../shared/contracts/connection";
import { describeError, useConnectionActions } from "../../../app/connection";
import { ipc } from "../../../lib/ipc";
import { MACHINE_LABELS as L } from "../labels";
import { useMachineToast } from "./use-machine-toast";

/** Machines on the user's tailnet that aren't saved yet; looked up on demand, connected to by tailnet claim. */
export function useNetworkMachines() {
  const [machines, setMachines] = useState<readonly NetworkMachine[]>([]);
  const actions = useConnectionActions();
  const toast = useMachineToast();

  const refresh = useCallback(() => {
    ipc.connection
      .network()
      .then((found) => setMachines(found ?? []))
      .catch(() => setMachines([]));
  }, []);

  const connect = useCallback(
    (machine: NetworkMachine) => {
      toast(L.network.connecting(machine.name));
      ipc.connection
        .claimNetwork(machine.url)
        .then((input) => actions.add(input, { activate: true }))
        .then(() => {
          setMachines((list) => list.filter((item) => item.url !== machine.url));
          toast(L.switched(machine.name));
        })
        .catch((error: unknown) => toast(describeError(error)));
    },
    [actions, toast],
  );

  return { machines, refresh, connect };
}
