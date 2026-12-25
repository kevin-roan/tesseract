import { Fragment, type RefObject } from "react";
import { Floating, MenuItem, MenuSeparator, nonEmptySections, type AnchorRect, type MenuSections } from "../../components/ActionMenu";
import type { NetworkMachine } from "../../../shared/contracts/connection";
import type { MachineRow } from "../../features/machines";
import { MachineMenuItem } from "./MachineMenuItem";
import { NetworkMachines } from "./NetworkMachines";
import styles from "./MachineMenu.module.css";

export interface MachineMenuProps {
  anchor: AnchorRect | null;
  machines: readonly MachineRow[];
  sections: MenuSections;
  network?: readonly NetworkMachine[];
  onConnect?: (machine: NetworkMachine) => void;
  onSwitch(id: string): void;
  /** Asks to remove a saved machine (hover delete button / right-click). */
  onRemove?: (id: string) => void;
  onClose(): void;
  ariaLabel?: string;
  ignoreRef?: RefObject<HTMLElement | null>;
}

export function MachineMenu({ anchor, machines, sections, network = [], onConnect, onSwitch, onRemove, onClose, ariaLabel, ignoreRef }: MachineMenuProps) {
  const visible = nonEmptySections(sections);
  return (
    <Floating open={anchor !== null} anchor={anchor} onClose={onClose} ariaLabel={ariaLabel} ignoreRef={ignoreRef} className={styles.menu}>
      {machines.map((machine) => (
        <MachineMenuItem
          key={machine.id}
          machine={machine}
          onSelect={() => {
            onClose();
            onSwitch(machine.id);
          }}
          onRemove={
            onRemove
              ? () => {
                  onClose();
                  onRemove(machine.id);
                }
              : undefined
          }
        />
      ))}
      {onConnect && network.length > 0 ? (
        <NetworkMachines
          machines={network}
          onSelect={(machine) => {
            onClose();
            onConnect(machine);
          }}
        />
      ) : null}
      {visible.map((section, sectionIndex) => (
        <Fragment key={sectionIndex}>
          {machines.length > 0 || sectionIndex > 0 ? <MenuSeparator /> : null}
          {section.map((entry, entryIndex) => (
            <MenuItem
              key={entry.id ?? `${sectionIndex}-${entryIndex}`}
              label={entry.label}
              icon={entry.icon}
              danger={entry.danger}
              disabled={entry.disabled}
              onClick={() => {
                onClose();
                entry.onSelect();
              }}
            />
          ))}
        </Fragment>
      ))}
    </Floating>
  );
}
