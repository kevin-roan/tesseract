import { router, type Href } from "expo-router";

import { NETWORK_COPY, NETWORK_ROUTE, TAILSCALE_COPY } from "../utils/content";
import { useTailscaleSignIn } from "./use-tailscale-sign-in";

/** The settings row of the Tesseract Network (Tailscale): who it is signed in as, and the way to its screen. */
export function useNetworkEntry() {
  const signIn = useTailscaleSignIn();
  return {
    signedIn: signIn.signedIn,
    title: NETWORK_COPY.entryTitle,
    subtitle: signIn.login ?? (signIn.phase === "signed_out" ? TAILSCALE_COPY.signedOutSubtitle : signIn.view.label),
    open: () => router.push(NETWORK_ROUTE as Href),
  };
}
