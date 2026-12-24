import { setAudioModeAsync } from "expo-audio";
import { Platform } from "react-native";

let held = false;

/** Plays over the silent switch and in the background, with other apps' audio lowered. */
export async function holdAudioSession(): Promise<void> {
  if (held || Platform.OS !== "ios") return;
  held = true;
  await setAudioModeAsync({
    allowsRecording: false,
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: "duckOthers",
  }).catch(() => undefined);
}

export function releaseAudioSession(): void {
  if (!held) return;
  held = false;
  void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
}
