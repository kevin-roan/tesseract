import { ToastLane } from "./ToastLane";
import { useToastHost } from "./use-toast-host";

export interface ToastHostProps {
  scope?: string;
}

export function ToastHost({ scope = "window" }: ToastHostProps) {
  useToastHost(scope);

  return (
    <>
      <ToastLane scope={scope} placement="bottom" />
      <ToastLane scope={scope} placement="bottom-right" />
    </>
  );
}
