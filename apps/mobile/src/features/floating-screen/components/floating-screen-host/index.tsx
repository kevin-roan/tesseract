import { useFloatingScreenHost } from "../../hooks/use-floating-screen-host";
import FloatingScreen from "../floating-screen";

/** A computer's screen, window or device floating over every screen of the app. Mounted once; another target or access starts a fresh session. */
const FloatingScreenHost = () => {
  const { target, concealed } = useFloatingScreenHost();
  return target ? <FloatingScreen key={`${target.sandboxId} ${target.device ?? ""} ${target.source} ${target.control}`} target={target} concealed={concealed} /> : null;
};

export default FloatingScreenHost;
