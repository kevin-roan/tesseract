import type { HostDeviceKind } from "@/features/host-shell/types";

import { useFloatingDevice } from "../../hooks/use-floating-device";
import { useFloatingScreen } from "../../hooks/use-floating-screen";
import type { FloatingScreenTarget } from "../../types";
import FloatingView from "../floating-view";

export type FloatingScreenProps = { target: FloatingScreenTarget; concealed: boolean };

const FloatingDesktop = ({ target, concealed }: FloatingScreenProps) => <FloatingView screen={useFloatingScreen(target)} concealed={concealed} />;

const FloatingDevice = ({ target, device, concealed }: FloatingScreenProps & { device: HostDeviceKind }) => (
  <FloatingView screen={useFloatingDevice(target, device)} concealed={concealed} />
);

const FloatingScreen = ({ target, concealed }: FloatingScreenProps) =>
  target.device ? <FloatingDevice target={target} device={target.device} concealed={concealed} /> : <FloatingDesktop target={target} concealed={concealed} />;

export default FloatingScreen;
