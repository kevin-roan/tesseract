import { AnimatePresence, motion } from "motion/react";
import { toast as toastMotion } from "../../theme/motion";
import { Toast } from "./Toast";
import type { ToastPlacement } from "./store";
import { useToastLane } from "./use-toast-lane";
import styles from "./Toast.module.css";

export interface ToastLaneProps {
  scope: string;
  placement: ToastPlacement;
}

export function ToastLane({ scope, placement }: ToastLaneProps) {
  const { current, dismiss, timer } = useToastLane(scope, placement);

  return (
    <div className={styles.host} data-placement={placement} aria-live="polite">
      <AnimatePresence mode="wait">
        {current ? (
          <motion.div
            key={current.id}
            className={styles.motion}
            variants={toastMotion}
            initial="initial"
            animate="animate"
            exit="exit"
            onPointerEnter={timer.pause}
            onPointerLeave={timer.resume}
          >
            <Toast
              message={current.message}
              title={current.title}
              icon={current.icon}
              tone={current.tone}
              action={current.action}
              onDismiss={() => dismiss(current.id)}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
