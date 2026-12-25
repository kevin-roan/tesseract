import { IconButton } from "../../../components/IconButton";
import { useReplySpeech } from "../hooks/use-reply-speech";

export interface SpeakButtonProps {
  /** The run the reply belongs to, or the message it is in a `sessionId`. */
  id: string;
  sessionId?: string;
  text: string;
  className?: string;
}

export function SpeakButton({ id, sessionId, text, className }: SpeakButtonProps) {
  const { icon, label, active, disabled, toggle } = useReplySpeech(id, text, sessionId);
  return <IconButton icon={icon} label={label} size={24} checked={active} disabled={disabled} className={className} onClick={toggle} />;
}
