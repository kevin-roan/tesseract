import { useCallback, useState } from "react";

import { useAccountEntry } from "@/features/account/hooks/use-account-entry";
import { isAccountServiceConfigured } from "@/features/account/utils/config";
import { useYourComputers } from "@/features/account-devices";
import { useNetworkEntry } from "@/features/network/hooks/use-network-entry";
import { useTailscaleSignIn } from "@/features/network/hooks/use-tailscale-sign-in";

import { DEFAULT_SETUP_MODE, ONBOARDING_COPY, SETUP_STEPS, type SetupMode } from "../utils/content";
import { useOnboardingNavigation } from "./use-onboarding-navigation";

/**
 * "Continue with Tailscale" first: the computers signed in with the same account connect on their own. A self-hosted
 * Tesseract account (only when its URL is configured) and pairing codes stay as alternatives.
 */
export function useOnboardingScreen() {
  const nav = useOnboardingNavigation();
  const tailscale = useTailscaleSignIn();
  const network = useNetworkEntry();
  const accountEntry = useAccountEntry();
  const computers = useYourComputers();
  const accountsEnabled = isAccountServiceConfigured();
  const [mode, setMode] = useState<SetupMode>(DEFAULT_SETUP_MODE);
  const [manualOpen, setManualOpen] = useState(false);
  const toggleManual = useCallback(() => setManualOpen((open) => !open), []);
  const accountSignedIn = accountsEnabled && accountEntry.signedIn;
  const signedIn = tailscale.signedIn || accountSignedIn;
  const started = signedIn || tailscale.pending || tailscale.phase === "error";
  const notice = tailscale.available ? null : { title: ONBOARDING_COPY.unavailableTitle, message: tailscale.view.message };
  const manualForced = !signedIn && notice !== null;

  return {
    signedIn,
    started,
    title: signedIn ? ONBOARDING_COPY.signedInTitle : ONBOARDING_COPY.title,
    subtitle: signedIn ? ONBOARDING_COPY.signedInSubtitle : ONBOARDING_COPY.subtitle,
    notice,
    tailscale,
    canSignIn: notice === null,
    showAccountSignIn: accountsEnabled && !signedIn && !tailscale.pending,
    account: accountSignedIn ? accountEntry : network,
    computers,
    mode,
    setMode,
    steps: SETUP_STEPS[mode],
    manualOpen: manualOpen || manualForced,
    canToggleManual: !manualForced,
    manualToggleLabel: manualOpen ? ONBOARDING_COPY.hideManual : ONBOARDING_COPY.pairManually,
    toggleManual,
    signIn: nav.signIn,
    signUp: nav.signUp,
    scan: nav.scan,
    manual: nav.manual,
  };
}
