import { useToastStore, type ToastPlacement } from "./store";
import { useToastTimer } from "./use-toast-timer";

export function useToastLane(scope: string, placement: ToastPlacement) {
  const current = useToastStore((state) => state.queue.find((item) => item.scope === scope && item.placement === placement));
  const dismiss = useToastStore((state) => state.dismiss);
  const timer = useToastTimer(current?.id ?? null, current?.timeoutMs ?? 0, dismiss);
  return { current, dismiss, timer };
}
