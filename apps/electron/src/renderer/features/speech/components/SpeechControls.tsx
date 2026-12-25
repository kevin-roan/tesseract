import { IconButton } from "../../../components/IconButton";
import { Spinner } from "../../../components/Spinner";
import type { SpeechPlayerState } from "../hooks/use-speech-player";
import { SPEECH_LABELS as L } from "../labels";

export function SpeechControls({ player }: { player: SpeechPlayerState }) {
  if (player.preparing) return <Spinner size={14} />;
  return (
    <>
      <IconButton icon="skip-back" label={L.back} size={24} onClick={player.back} />
      <IconButton icon={player.face.icon} label={player.face.label} size={24} disabled={player.recording} onClick={player.toggle} />
      <IconButton icon="skip-forward" label={L.forward} size={24} onClick={player.forward} />
    </>
  );
}
