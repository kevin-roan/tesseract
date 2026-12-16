import * as Font from "expo-font";
import * as SplashScreen from "expo-splash-screen";
// Per-weight entry points: the package barrels pull in every face of the family.
import { GeistMono_400Regular } from "@expo-google-fonts/geist-mono/400Regular";
import { GeistMono_500Medium } from "@expo-google-fonts/geist-mono/500Medium";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_400Regular_Italic } from "@expo-google-fonts/inter/400Regular_Italic";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";

import { setFontsLoaded } from "@/hooks/use-font-status";
import { Durations } from "@/theme";

export const FONT_GRACE_MS = 100;
export const AFTER_LAUNCH_TIMEOUT_MS = 1500;

const faces = {
  Inter_400Regular,
  Inter_400Regular_Italic,
  Inter_500Medium,
  Inter_600SemiBold,
  GeistMono_400Regular,
  GeistMono_500Medium,
};

/** Holds the native splash and starts loading fonts; a failed load leaves the system font in place. */
export function beginLaunch(): void {
  SplashScreen.setOptions({ duration: Durations.fast, fade: true });
  void SplashScreen.preventAutoHideAsync().catch(() => undefined);
  setFontsLoaded(false);
  Font.loadAsync(faces).then(
    () => setFontsLoaded(true),
    () => undefined,
  );
}

export function endLaunch(): void {
  SplashScreen.hide();
}
