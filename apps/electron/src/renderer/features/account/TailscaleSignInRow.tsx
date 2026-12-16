import { ButtonRow, PreferenceRow } from "../../components/PreferenceRows";
import { useTailscaleSignIn } from "./hooks/use-tailscale-sign-in";
import { TAILSCALE_SIGN_IN_LABELS as L } from "./labels";

/** Sign in with Tailscale / Sign out for this computer's node, as one preference row. */
export function TailscaleSignInRow() {
  const { view, busy, error, run } = useTailscaleSignIn();
  if (!view) return null;
  const subtitle = error ?? view.subtitle;
  if (!view.action) return <PreferenceRow title={L.title} subtitle={subtitle} />;
  const action = view.action;
  return (
    <ButtonRow
      title={L.title}
      subtitle={subtitle}
      label={action === "sign-in" ? L.signIn : L.signOut}
      variant={action === "sign-in" ? "primary" : "secondary"}
      busy={busy}
      disabled={busy}
      onActivate={() => run(action)}
    />
  );
}
