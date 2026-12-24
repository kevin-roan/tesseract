import { create } from "zustand";
import type { Tone } from "../../theme/colors";
import type { IconName } from "../../theme/icons";
import { TOAST_TIMEOUT_MS } from "./constants";

export interface ToastAction {
  label: string;
  run(): void;
}

export type ToastPlacement = "bottom" | "bottom-right";

export interface ToastItem {
  id: number;
  message: string;
  title?: string;
  icon?: IconName;
  placement: ToastPlacement;
  timeoutMs: number;
  action?: ToastAction;
  tone?: Tone;
  scope: string;
}

interface ToastState {
  queue: ToastItem[];
  push(item: Omit<ToastItem, "id">): number;
  dismiss(id: number): void;
  dropScope(scope: string): void;
}

let nextId = 1;

export const useToastStore = create<ToastState>((set) => ({
  queue: [],
  push: (item) => {
    const id = nextId++;
    set((state) => ({ queue: [...state.queue, { ...item, id }] }));
    return id;
  },
  dismiss: (id) => set((state) => ({ queue: state.queue.filter((item) => item.id !== id) })),
  dropScope: (scope) =>
    set((state) => (state.queue.some((item) => item.scope === scope) ? { queue: state.queue.filter((item) => item.scope !== scope) } : state)),
}));

export interface ToastOptions {
  /** Shows the toast as a card: the title above the message, the action below it. */
  title?: string;
  icon?: IconName;
  /** Each placement has its own queue. */
  placement?: ToastPlacement;
  timeoutMs?: number;
  action?: ToastAction;
  /** Leads the message with the tone's icon, e.g. `danger` for a failure. */
  tone?: Tone;
  scope?: string;
}

export function showToast(message: string, options: ToastOptions = {}): number {
  return useToastStore.getState().push({
    message,
    title: options.title,
    icon: options.icon,
    placement: options.placement ?? "bottom",
    timeoutMs: options.timeoutMs ?? TOAST_TIMEOUT_MS.default,
    action: options.action,
    tone: options.tone,
    scope: options.scope ?? "window",
  });
}
