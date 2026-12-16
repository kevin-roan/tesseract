import { VerdictDialog } from "../pages/verdicts/dialog/VerdictDialog";
import { PairPhoneDialog } from "../pages/preferences/shared/PairPhoneDialog";
import { AboutDialog } from "./AboutDialog";
import { useShellDialogs } from "./hooks/use-shell-dialogs";
import { MachineDialogs } from "./machines/MachineDialogs";

export function ShellDialogs() {
  const dialog = useShellDialogs((store) => store.dialog);
  const close = useShellDialogs((store) => store.close);
  return (
    <>
      {dialog === "pair" || dialog === "pair-host" ? <PairPhoneDialog open target={dialog === "pair-host" ? "host" : "direct"} onClose={close} /> : null}
      <AboutDialog open={dialog === "about"} onClose={close} />
      <MachineDialogs />
      <VerdictDialog />
    </>
  );
}
