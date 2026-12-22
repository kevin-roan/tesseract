import Banner, { BANNER_COLORS } from "../banner";
import { useToast } from "./use-toast";

export { showToast, type ToastInput } from "./store";

/** Mounted once in the root layout; shows the latest `showToast` as a colored bar under the status bar. */
const ToastHost = () => {
  const { toast, dismiss } = useToast();
  if (!toast) return null;
  const { message, tone = "neutral", actionLabel, onAction } = toast;

  return (
    <Banner
      message={message}
      color={BANNER_COLORS[tone]}
      actionLabel={actionLabel}
      onAction={
        onAction
          ? () => {
              dismiss();
              onAction();
            }
          : undefined
      }
      elevation={1}
      testID="toast"
    />
  );
};

export default ToastHost;
