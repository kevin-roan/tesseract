import type { NetworkMachine } from "../../../shared/contracts/connection";
import { MenuSeparator } from "../../components/ActionMenu";
import { MACHINE_LABELS } from "../../features/machines";
import styles from "./MachineMenu.module.css";

const L = MACHINE_LABELS.network;

export interface NetworkMachinesProps {
  machines: readonly NetworkMachine[];
  onSelect(machine: NetworkMachine): void;
}

export function NetworkMachines({ machines, onSelect }: NetworkMachinesProps) {
  return (
    <>
      <MenuSeparator />
      <div className={styles.heading}>{L.title}</div>
      {machines.map((machine) => (
        <div key={machine.url} className={styles.row}>
          <button type="button" role="menuitem" tabIndex={-1} title={machine.url} className={styles.item} onClick={() => onSelect(machine)}>
            <span className={styles.text}>
              <span className={styles.label}>{machine.name}</span>
              <span className={styles.detail}>{L.kinds[machine.kind]}</span>
            </span>
            <span className={styles.detail}>{L.connect}</span>
          </button>
        </div>
      ))}
    </>
  );
}
