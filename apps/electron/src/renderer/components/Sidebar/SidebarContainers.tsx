import { AnimatedList, AnimatedListItem } from "../AnimatedList";
import { Crossfade } from "../Presence";
import type { SidebarContainerItem, SidebarContainersState } from "./model";
import { SidebarContainerRow } from "./SidebarContainerRow";
import { SidebarStatus } from "./SidebarStatus";
import styles from "./Sidebar.module.css";

export interface SidebarContainersLabels {
  loading: string;
  unavailable: string;
  setUp: string;
  hostDown: string;
  openHost: string;
  empty: string;
  create: string;
}

export interface SidebarContainersProps {
  state: SidebarContainersState;
  items: readonly SidebarContainerItem[];
  labels: SidebarContainersLabels;
  selected?: string | null;
  onOpen?: (name: string) => void;
  onOpenRequest?: (name: string) => void;
  onStart?: (name: string) => void;
  onStop?: (name: string) => void;
  onCreate?: () => void;
  onSetUp?: () => void;
  onOpenHost?: () => void;
}

export function SidebarContainers({ state, items, labels, selected = null, onOpen, onOpenRequest, onStart, onStop, onCreate, onSetUp, onOpenHost }: SidebarContainersProps) {
  return (
    <Crossfade id={state} speed="fast">
      {state === "loading" ? <SidebarStatus loading message={labels.loading} /> : null}
      {state === "unavailable" ? <SidebarStatus message={labels.unavailable} actionLabel={labels.setUp} onAction={onSetUp} /> : null}
      {state === "hostDown" ? <SidebarStatus message={labels.hostDown} actionLabel={labels.openHost} onAction={onOpenHost} /> : null}
      {state === "empty" ? <SidebarStatus message={labels.empty} actionLabel={labels.create} onAction={onCreate} /> : null}
      {state === "ready" ? (
        <AnimatedList gap={1} className={styles.projectList}>
          {items.map((item) => {
            const open = item.request ? onOpenRequest : onOpen;
            return (
              <AnimatedListItem key={item.name}>
                <SidebarContainerRow
                  name={item.name}
                  activity={item.activity}
                  status={item.status}
                  attention={item.attention}
                  attentionLabel={item.attentionLabel}
                  selected={!item.request && item.name === selected}
                  onOpen={open ? () => open(item.name) : undefined}
                  onStart={onStart ? () => onStart(item.name) : undefined}
                  onStop={onStop ? () => onStop(item.name) : undefined}
                />
              </AnimatedListItem>
            );
          })}
        </AnimatedList>
      ) : null}
    </Crossfade>
  );
}
