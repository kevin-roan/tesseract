import Notice from "@/components/ui/notice";

import type { TailscaleSignInState } from "../../hooks/use-tailscale-sign-in";
import { TAILSCALE_COPY } from "../../utils/content";

export type TailscaleStatusProps = { signIn: TailscaleSignInState; testID?: string };

/** The sign-in progress while it needs the user (login page, error) or is connecting; nothing once signed in or out. */
const TailscaleStatus = ({ signIn, testID = "tailscale-status" }: TailscaleStatusProps) => {
  if (signIn.phase === "signed_out" || signIn.phase === "running") {
    return signIn.error ? <Notice tone="danger" message={signIn.error} testID={`${testID}-error`} /> : null;
  }
  const action =
    signIn.phase === "needs_login" ? TAILSCALE_COPY.openSignIn : signIn.phase === "error" ? TAILSCALE_COPY.retry : undefined;
  return (
    <>
      <Notice
        tone={signIn.view.tone}
        title={signIn.view.label}
        message={signIn.view.message}
        actionLabel={action}
        onAction={action ? signIn.signIn : undefined}
        testID={testID}
      />
      {signIn.error ? <Notice tone="danger" message={signIn.error} testID={`${testID}-error`} /> : null}
    </>
  );
};

export default TailscaleStatus;
