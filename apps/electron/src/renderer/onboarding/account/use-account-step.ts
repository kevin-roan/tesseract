import { useAccountState } from "../../features/account/hooks/use-account-state";
import { useSignIn } from "../../features/account/hooks/use-sign-in";
import { useTailscaleSignIn } from "../../features/account/hooks/use-tailscale-sign-in";
import { accountConfigured, accountName } from "../../features/account/model";
import { useOnboardingNavigation, useReportStepStatus } from "../shell";
import { networkRow } from "./model";

export function useAccountStep() {
  const navigation = useOnboardingNavigation();
  const state = useAccountState();
  const tailscale = useTailscaleSignIn();
  const form = useSignIn(state);
  const account = state?.account ?? null;
  const withAccount = accountConfigured(state);
  const done = withAccount ? Boolean(account) : Boolean(tailscale.view?.signedIn);
  useReportStepStatus("account", done ? "done" : null);
  return {
    loading: state === null,
    withAccount,
    done,
    tailscale,
    form,
    who: account ? accountName(account) : null,
    persisted: state?.persisted ?? true,
    network: account ? networkRow(tailscale.state) : null,
    back: navigation.back,
    next: navigation.next,
    skip: navigation.skip,
  };
}
