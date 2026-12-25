import { notifySpeechError } from "../notify";
import { useSpeechPlayer } from "./use-speech-player";
import { useSpeechView } from "./use-speech-view";

export function useSpeechBar(ids: readonly string[]) {
  const reading = useSpeechView(ids, notifySpeechError);
  const player = useSpeechPlayer();
  return { open: reading && player.active, player };
}
