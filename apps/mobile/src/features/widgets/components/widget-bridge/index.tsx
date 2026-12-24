import { useWidgetSnapshot } from "../../hooks/use-widget-snapshot";
import { useWidgetSync } from "../../hooks/use-widget-sync";

/** Keeps the home and lock screen widgets on the active computer's data. Mounted once, paired only. */
const WidgetBridge = () => {
  useWidgetSync(useWidgetSnapshot());
  return null;
};

export default WidgetBridge;
