import { useYourComputers, YourComputers } from "@/features/account-devices";
import PairView from "@/features/sandbox/components/pair-view";

export default function PairScreen() {
  const computers = useYourComputers();
  return <PairView>{computers.signedIn ? <YourComputers computers={computers} testID="pair-computers" /> : null}</PairView>;
}
